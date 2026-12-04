"""Service layer for the tenant rent ledger.

Two responsibilities:

1. **Materializing charges.** Periods that have begun by the host's date are
   turned into ``rent_charges`` rows on demand, when the ledger is read or a
   schedule is written. Generation is idempotent (it skips period starts that
   already exist), so there is no worker to run, nothing to backfill after
   downtime, and no drift between a schedule and its charges.

2. **Assembling the ledger.** Charges and attributed payments are handed to the
   pure FIFO allocator and the result is shaped into the response. A ledger
   read as of a past date leaves later charges in place and leaves them out of
   the response.

All data access goes through repositories; this module never imports SQLAlchemy.
"""
from __future__ import annotations

import datetime as _dt
import logging
import uuid
from decimal import Decimal

from app.core.rent_ledger_enums import RENT_CHARGE_TYPE_LABELS
from app.db.session import unit_of_work
from app.repositories.applicants import applicant_repo
from app.repositories.rent import (
    rent_charge_repo,
    rent_kept_overpayment_repo,
    rent_schedule_repo,
)
from app.schemas.rent.rent_charge_response import RentChargeResponse
from app.schemas.rent.rent_ledger_response import RentLedgerResponse
from app.schemas.rent.rent_payment_application import RentPaymentApplication
from app.schemas.rent.rent_payment_response import RentPaymentResponse
from app.schemas.rent.rent_period_summary import RentPeriodSummary
from app.schemas.rent.rent_schedule_response import RentScheduleResponse
from app.services.rent import rent_period_math as period_math
from app.services.rent.rent_allocation import (
    ChargeInput,
    PaymentInput,
    allocate,
)
from app.services.rent.tenant_allocation import TenantAllocation

logger = logging.getLogger(__name__)

_ZERO = Decimal("0.00")


class TenantNotFoundError(LookupError):
    """No applicant with that id in this organization."""


def _period_label(start: _dt.date, end: _dt.date, cadence: str | None) -> str:
    """Human label for a period.

    Monthly periods aligned to a calendar month read as "August 2026"; anything
    else reads as a date range, because "August 2026" would be actively
    misleading for a period running Aug 15 to Sep 14.
    """
    if (
        cadence == "monthly"
        and start.day == 1
        and end.month == start.month
        and end.year == start.year
    ):
        return start.strftime("%B %Y")
    # ``%-d`` is a glibc extension that raises on Windows, so day numbers are
    # stripped of their leading zero by hand.
    def day(d: _dt.date) -> str:
        return f"{d.strftime('%b')} {d.day}"

    if start.year == end.year:
        return f"{day(start)} – {day(end)}, {end.year}"
    return f"{day(start)}, {start.year} – {day(end)}, {end.year}"


async def _generate_charges_for_schedule(
    db, *, schedule, through: _dt.date,
) -> int:
    """Reconcile one schedule's charges with what the schedule now implies.

    Three things happen, and all three matter:

    - **Insert** a charge for any period begun by ``through`` that has none.
    - **Re-truncate** an existing charge whose period or amount no longer
      matches the schedule. Setting an ``end_date`` part-way through a month
      has to shorten the charge already written for that month; skipping
      existing periods (the obvious implementation) silently leaves the tenant
      owing a full month they did not stay.
    - **Retire** charges for periods the schedule no longer produces at all —
      those now entirely past ``end_date`` — so shortening a tenancy does not
      leave phantom future rent on the books. A charge is never retired just
      for beginning after ``through``: a ledger read as of a past date must
      not delete what a later read wrote.

    Waived charges are left untouched — the host has made an explicit decision
    about them, and regenerating would quietly undo it.

    Returns the number of rows inserted.
    """
    existing = {
        c.period_start: c
        for c in await rent_charge_repo.list_for_schedule(db, schedule_id=schedule.id)
    }
    # Charges already written past ``through`` are reconciled too, so the
    # schedule decides their fate rather than the date this call was made with.
    periods = period_math.billed_periods(
        schedule.start_date, schedule.cadence, schedule.amount,
        max([through, *existing]), schedule.end_date,
    )

    created = 0
    wanted: set[_dt.date] = set()
    for _index, begin, finish, amount in periods:
        wanted.add(begin)
        current = existing.get(begin)
        if current is None:
            if begin > through:
                continue
            await rent_charge_repo.create(
                db,
                user_id=schedule.user_id,
                organization_id=schedule.organization_id,
                applicant_id=schedule.applicant_id,
                schedule_id=schedule.id,
                charge_type="rent",
                period_start=begin,
                period_end=finish,
                # Rent is owed from the first day of the period it covers.
                # Whether being short of it counts as *late* is a separate
                # question, answered by the schedule's ``grace_days``.
                due_date=begin,
                amount=amount,
            )
            created += 1
            continue
        if current.waived_at is not None:
            continue
        if current.period_end != finish or current.amount != amount:
            await rent_charge_repo.retime(
                db, charge=current, period_end=finish, amount=amount,
            )

    # Periods the schedule no longer produces under its current end_date.
    for begin, charge in existing.items():
        if begin not in wanted and charge.waived_at is None:
            await rent_charge_repo.soft_delete(db, charge=charge)

    return created


async def ensure_charges_generated(
    db, *, organization_id: uuid.UUID, applicant_id: uuid.UUID,
    through: _dt.date,
) -> int:
    """Bring one tenant's charges up to the host's ``through`` across all their schedules."""
    schedules = await rent_schedule_repo.list_for_applicant(
        db, organization_id=organization_id, applicant_id=applicant_id,
    )
    total = 0
    for schedule in schedules:
        total += await _generate_charges_for_schedule(
            db, schedule=schedule, through=through,
        )
    return total


def _overdue_after(charge, schedules_by_id: dict) -> _dt.date | None:
    schedule = schedules_by_id.get(charge.schedule_id)
    if schedule is None or schedule.grace_days is None:
        return None
    return charge.due_date + _dt.timedelta(days=schedule.grace_days)


async def load_tenant_allocation(
    db,
    *,
    organization_id: uuid.UUID,
    applicant_id: uuid.UUID,
    as_of: _dt.date,
    ignore_choice_for: uuid.UUID | None = None,
) -> TenantAllocation:
    """Allocate one tenant's payments to their charges as of the host's date.

    Charges are generated up to ``as_of`` first. A keep-overpayment choice is
    applied only while its payment still has the amount the choice was made
    for; ``ignore_choice_for`` leaves one payment's choice out, which is how
    the keep service sees what that payment would carry forward without it.
    """
    await ensure_charges_generated(
        db, organization_id=organization_id,
        applicant_id=applicant_id, through=as_of,
    )

    schedules = list(
        await rent_schedule_repo.list_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        ),
    )
    # Rent for periods beginning after ``as_of`` exists once a later date has
    # been read; a past-date view leaves it out rather than deleting it.
    # One-off charges are entered by the host and always show.
    charges = [
        c
        for c in await rent_charge_repo.list_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
        if c.schedule_id is None or c.period_start <= as_of
    ]
    payments = list(
        await rent_charge_repo.list_payments_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        ),
    )
    choices = {
        row.transaction_id: row
        for row in await rent_kept_overpayment_repo.list_for_applicant(
            db, organization_id=organization_id, applicant_id=applicant_id,
        )
    }
    applied = frozenset(
        p.id
        for p in payments
        if p.id in choices
        and p.id != ignore_choice_for
        and choices[p.id].payment_amount == p.amount
    )

    schedules_by_id = {s.id: s for s in schedules}
    result = allocate(
        charges=[
            ChargeInput(
                id=c.id,
                due_date=c.due_date,
                period_end=c.period_end,
                amount=c.amount,
                is_waived=c.waived_at is not None,
                overdue_after=_overdue_after(c, schedules_by_id),
                sort_key=(c.created_at, str(c.id)),
            )
            for c in charges
        ],
        payments=[
            PaymentInput(
                id=p.id,
                paid_on=p.transaction_date,
                amount=p.amount,
                sort_key=(p.created_at, str(p.id)),
                kept=choices[p.id].kept_amount if p.id in applied else _ZERO,
                kept_charge_id=choices[p.id].charge_id if p.id in applied else None,
            )
            for p in payments
        ],
    )
    return TenantAllocation(
        schedules=schedules,
        charges=charges,
        payments=payments,
        choices=choices,
        applied_choices=applied,
        result=result,
    )


async def get_ledger(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    as_of: _dt.date,
) -> RentLedgerResponse:
    """The full rent picture for one tenant as of the host's date, charges refreshed first."""
    async with unit_of_work() as db:
        applicant = await applicant_repo.get(
            db,
            applicant_id=applicant_id,
            organization_id=organization_id,
            user_id=user_id,
        )
        if applicant is None:
            raise TenantNotFoundError(str(applicant_id))
        loaded = await load_tenant_allocation(
            db, organization_id=organization_id, applicant_id=applicant_id, as_of=as_of,
        )

    schedules, charges, payments = loaded.schedules, loaded.charges, loaded.payments
    result = loaded.result
    schedules_by_id = {s.id: s for s in schedules}

    charges_by_id = {c.id: c for c in charges}
    payments_by_id = {p.id: p for p in payments}
    settlement_by_id = {s.charge_id: s for s in result.settlements}

    cadence_by_charge = {
        c.id: (
            schedules_by_id[c.schedule_id].cadence
            if c.schedule_id in schedules_by_id
            else None
        )
        for c in charges
    }

    # A generated charge worth less than its schedule's amount was prorated —
    # a part-month tenancy at one end or the other. Surfacing the undivided
    # amount lets the UI explain the shortfall rather than just show it.
    full_amount_by_charge = {
        c.id: schedules_by_id[c.schedule_id].amount
        for c in charges
        if c.schedule_id in schedules_by_id
        and c.amount != schedules_by_id[c.schedule_id].amount
    }

    charge_responses: list[RentChargeResponse] = []
    for settlement in result.settlements:
        charge = charges_by_id[settlement.charge_id]
        charge_responses.append(
            RentChargeResponse(
                id=charge.id,
                schedule_id=charge.schedule_id,
                charge_type=charge.charge_type,
                period_start=charge.period_start,
                period_end=charge.period_end,
                due_date=charge.due_date,
                amount=charge.amount,
                full_amount=full_amount_by_charge.get(charge.id),
                description=charge.description,
                waived_at=charge.waived_at,
                waived_reason=charge.waived_reason,
                allocated=settlement.allocated,
                remaining=settlement.remaining,
                status=settlement.status(as_of),
                applications=[
                    RentPaymentApplication(
                        transaction_id=app.payment_id,
                        paid_on=payments_by_id[app.payment_id].transaction_date,
                        amount=app.amount,
                        payer_name=payments_by_id[app.payment_id].payer_name,
                        payment_total=payments_by_id[app.payment_id].amount,
                    )
                    for app in settlement.applications
                ],
                overpaid=settlement.overpaid,
            ),
        )

    # Which periods each payment landed on — the reverse of the applications
    # above, so the payment list can annotate every row.
    applied_labels: dict[uuid.UUID, list[str]] = {}
    for settlement in result.settlements:
        charge = charges_by_id[settlement.charge_id]
        label = _applied_to_label(charge, cadence_by_charge.get(charge.id))
        for app in settlement.applications:
            applied_labels.setdefault(app.payment_id, []).append(label)

    payment_responses = [
        RentPaymentResponse(
            transaction_id=p.id,
            paid_on=p.transaction_date,
            amount=p.amount,
            payer_name=p.payer_name,
            payment_method=p.payment_method,
            unapplied=result.unapplied.get(p.id, _ZERO),
            applied_to=applied_labels.get(p.id, []),
            keeps_overpayment=p.id in loaded.choices,
            overpaid=(
                result.overpayments[p.id].amount if p.id in result.overpayments else _ZERO
            ),
            keep_choice_outdated=(
                p.id in loaded.choices and p.id not in loaded.applied_choices
            ),
            keepable_overpayment=_keepable_overpayment(loaded, p.id),
        )
        for p in payments
    ]

    current = _current_period(
        charges=charges,
        settlement_by_id=settlement_by_id,
        cadence_by_charge=cadence_by_charge,
        full_amount_by_charge=full_amount_by_charge,
        as_of=as_of,
    )

    return RentLedgerResponse(
        applicant_id=applicant_id,
        as_of=as_of,
        schedules=[RentScheduleResponse.model_validate(s) for s in schedules],
        charges=charge_responses,
        payments=payment_responses,
        current_period=current,
        total_charged=result.total_charged,
        total_paid=(
            result.total_allocated + result.total_unapplied + result.total_overpaid
        ),
        kept_overpayment=result.total_overpaid,
        balance=result.balance,
        unapplied_credit=result.total_unapplied,
    )


def _keepable_overpayment(loaded: TenantAllocation, payment_id: uuid.UUID) -> Decimal:
    """What keeping this payment's extra would set aside now; zero if not offered."""
    if payment_id in loaded.applied_choices:
        return _ZERO
    offer = loaded.result.keepable_extra(payment_id)
    return offer.amount if offer is not None else _ZERO


def _applied_to_label(charge, cadence: str | None) -> str:
    """What a payment went towards.

    A one-off has no period worth naming: its span usually collapses to the due
    date, which would read as "Mar 5 – Mar 5, 2026".
    """
    if charge.charge_type == "rent":
        return _period_label(charge.period_start, charge.period_end, cadence)
    name = charge.description or RENT_CHARGE_TYPE_LABELS[charge.charge_type]
    due = charge.due_date
    return f"{name} ({due.strftime('%b')} {due.day}, {due.year})"


def _current_period(
    *, charges, settlement_by_id, cadence_by_charge, full_amount_by_charge,
    as_of: _dt.date,
) -> RentPeriodSummary | None:
    """The rent charge whose period contains ``as_of``.

    Only ``rent`` charges qualify — a late fee dated today is not "this
    month's rent". When several match (overlapping one-offs are possible), the
    one that started most recently wins.
    """
    candidates = [
        c
        for c in charges
        if c.charge_type == "rent"
        and c.period_start <= as_of <= c.period_end
    ]
    if not candidates:
        return None
    charge = max(candidates, key=lambda c: (c.period_start, c.created_at))
    settlement = settlement_by_id[charge.id]
    return RentPeriodSummary(
        charge_id=charge.id,
        label=_period_label(
            charge.period_start, charge.period_end,
            cadence_by_charge.get(charge.id),
        ),
        period_start=charge.period_start,
        period_end=charge.period_end,
        amount=charge.amount,
        full_amount=full_amount_by_charge.get(charge.id),
        allocated=settlement.allocated,
        remaining=settlement.remaining,
        status=settlement.status(as_of),
    )
