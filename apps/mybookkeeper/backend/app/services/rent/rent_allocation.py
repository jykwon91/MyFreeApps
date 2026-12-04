"""FIFO allocation of tenant payments against tenant charges.

Deliberately pure: it takes plain value objects, not ORM rows or a session, so
the settlement rule is testable in isolation and cannot accidentally depend on
query order or lazy loading.

**The rule.** Charges are consumed oldest-first by due date; payments are
applied oldest-first by payment date. Each payment fills the oldest charge that
still has a remaining balance, spilling into the next charge when it more than
covers one. This is the standard rental application-of-funds convention and it
is what makes a weekly payer against a monthly charge legible: four $375
payments fill one $1,500 month exactly, and the fifth opens the next month.

**Why derived rather than stored.** Allocation is a total function of
(charges, payments). Persisting it would create a second copy that goes stale
the moment a payment is edited, re-attributed to a different tenant, or
soft-deleted — and the failure would be silent, because a stale allocation
still reads as a valid one. Recomputing costs a single pass over a few hundred
rows per tenant.

**Keeping an overpayment.** A host can choose to keep what one payment paid
beyond the first charge it landed on as an overpayment instead of letting it
spill forward. The choice is a fixed amount, the one the host was shown: it is
set aside from the payment before allocation, and the rest of the payment is
applied oldest-first as usual. Set-aside money is applied to nothing and is
never counted toward the balance or as credit, so the tenant still owes every
later period in full. Fixing the amount matters: if the choice were "whatever
this payment has left over", adding an earlier fee or editing an earlier
payment down would silently grow it, and it could swallow a whole later month.
It is opt-in per payment because spilling is what makes a prepayment count, and
a weekly payer's lump prepayments depend on it.

**What is not rent.** Security-deposit transactions are excluded upstream by
the repository query: a deposit is held, not earned, so letting it settle a
rent charge would show a tenant as paid-up on money the host owes back.
"""
from __future__ import annotations

import datetime as _dt
from dataclasses import dataclass, field
from decimal import Decimal

_ZERO = Decimal("0.00")


@dataclass(frozen=True, slots=True)
class ChargeInput:
    """The subset of a charge the allocator needs."""

    id: object
    due_date: _dt.date
    amount: Decimal
    # Last day of the period this charge covers. Drives the overdue rule below;
    # for a one-off charge with no real span it equals ``due_date``.
    period_end: _dt.date
    is_waived: bool = False
    # Last day the charge can be short without being called overdue. Defaults
    # to ``period_end``: a tenant part-way through the period they are paying
    # for is *in progress*, not delinquent. This is the whole point of the
    # domain — a monthly charge paid weekly is short for most of the month by
    # construction, and flagging that as overdue would make the ledger cry wolf
    # every week. A host who enforces a hard due date (rent due the 1st, late
    # after the 5th) sets this explicitly instead.
    overdue_after: _dt.date | None = None
    # Tie-break for charges sharing a due date, so allocation is deterministic
    # regardless of the order rows come back from the database.
    sort_key: tuple = ()


@dataclass(frozen=True, slots=True)
class PaymentInput:
    """The subset of a payment the allocator needs."""

    id: object
    paid_on: _dt.date
    amount: Decimal
    sort_key: tuple = ()
    # Set aside as a kept overpayment before the rest is allocated. Never more
    # than ``amount``: the caller only passes a choice made for this amount.
    kept: Decimal = _ZERO
    # The charge the kept amount was shown on, so it can be displayed there.
    kept_charge_id: object = None


@dataclass(frozen=True, slots=True)
class Application:
    """One payment's contribution to one charge."""

    charge_id: object
    payment_id: object
    amount: Decimal


@dataclass(frozen=True, slots=True)
class Overpayment:
    """The amount of one payment set aside as a kept overpayment.

    ``charge_id`` is the charge it was kept on, or ``None`` when that charge is
    no longer in the ledger (it is still set aside: the host's choice stands).
    """

    charge_id: object
    payment_id: object
    amount: Decimal


@dataclass(slots=True)
class ChargeSettlement:
    charge_id: object
    due_date: _dt.date
    period_end: _dt.date
    amount: Decimal
    allocated: Decimal
    is_waived: bool
    overdue_after: _dt.date | None = None
    applications: list[Application] = field(default_factory=list)
    # Kept overpayments shown on this charge. Never part of ``allocated``, so
    # they settle nothing.
    overpaid: Decimal = _ZERO

    @property
    def remaining(self) -> Decimal:
        if self.is_waived:
            return _ZERO
        return self.amount - self.allocated

    def status(self, as_of: _dt.date) -> str:
        if self.is_waived:
            return "waived"
        if self.allocated >= self.amount:
            return "paid"
        deadline = self.overdue_after or self.period_end
        if as_of > deadline:
            return "overdue"
        return "partial" if self.allocated > _ZERO else "open"


@dataclass(slots=True)
class AllocationResult:
    settlements: list[ChargeSettlement]
    # Payment id -> amount not applied to any charge. Non-zero when the tenant
    # has paid ahead of what has been charged so far; it is a credit, not an
    # error, and it lands on the next generated charge automatically.
    unapplied: dict[object, Decimal]
    # Payment id -> the amount it set aside as a kept overpayment.
    overpayments: dict[object, Overpayment] = field(default_factory=dict)
    # Payment id -> the date it was paid, for telling prepayment from catch-up.
    paid_on: dict[object, _dt.date] = field(default_factory=dict)

    @property
    def total_charged(self) -> Decimal:
        return sum(
            (s.amount for s in self.settlements if not s.is_waived), start=_ZERO,
        )

    @property
    def total_allocated(self) -> Decimal:
        return sum((s.allocated for s in self.settlements), start=_ZERO)

    @property
    def total_unapplied(self) -> Decimal:
        return sum(self.unapplied.values(), start=_ZERO)

    @property
    def total_overpaid(self) -> Decimal:
        return sum((o.amount for o in self.overpayments.values()), start=_ZERO)

    @property
    def balance(self) -> Decimal:
        """Positive = tenant owes; negative = tenant is in credit.

        Kept overpayments are left out on purpose: they reduce nothing.
        """
        return self.total_charged - self.total_allocated - self.total_unapplied

    def keepable_extra(self, payment_id: object) -> Overpayment | None:
        """What keeping this payment's overpayment would set aside, and where.

        The extra is what the payment pays past the charge it is for (the
        first one it lands on) and ahead of time: amounts on later charges not
        yet due on the day it was paid, plus any credit. Money on a charge
        already due when paid is rent owed, so a catch-up payment, a fee paid
        with the rent or a weekly payer finishing last month is never offered.
        Charges are applied in due-date order, so the extra is always the tail
        of the payment, and setting it aside leaves the charge it is for and
        every charge due by then exactly as paid as before.

        ``None`` when there is nothing to keep, and also when the first charge
        the payment lands on already holds money spilled in from an earlier
        payment: then the earlier payment is the one paying ahead, and it is
        the one offered. The amount is shown on that first charge.
        """
        paid_on = self.paid_on.get(payment_id)
        first_charge: ChargeSettlement | None = None
        ahead = _ZERO
        for settlement in self.settlements:
            for app in settlement.applications:
                if app.payment_id != payment_id:
                    continue
                if first_charge is None:
                    first_charge = settlement
                elif paid_on is not None and settlement.due_date > paid_on:
                    ahead += app.amount
        if first_charge is None:
            return None
        extra = ahead + self.unapplied.get(payment_id, _ZERO)
        if extra <= _ZERO or self._has_carry_in(first_charge, payment_id):
            return None
        return Overpayment(
            charge_id=first_charge.charge_id, payment_id=payment_id, amount=extra,
        )

    def _has_carry_in(self, charge: ChargeSettlement, payment_id: object) -> bool:
        """Whether an earlier payment spilled into ``charge``."""
        first_charge_of: dict[object, object] = {}
        for settlement in self.settlements:
            for app in settlement.applications:
                first_charge_of.setdefault(app.payment_id, settlement.charge_id)
        for app in charge.applications:
            if app.payment_id == payment_id:
                return False
            if first_charge_of[app.payment_id] != charge.charge_id:
                return True
        return False


def allocate(
    charges: list[ChargeInput], payments: list[PaymentInput],
) -> AllocationResult:
    """Apply ``payments`` to ``charges`` oldest-first.

    Waived charges are carried through so the ledger can still display them,
    but they absorb nothing.
    """
    ordered_charges = sorted(charges, key=lambda c: (c.due_date, c.sort_key))
    ordered_payments = sorted(payments, key=lambda p: (p.paid_on, p.sort_key))

    settlements = [
        ChargeSettlement(
            charge_id=c.id,
            due_date=c.due_date,
            period_end=c.period_end,
            amount=c.amount,
            allocated=_ZERO,
            is_waived=c.is_waived,
            overdue_after=c.overdue_after,
        )
        for c in ordered_charges
    ]
    unapplied: dict[object, Decimal] = {}
    overpayments: dict[object, Overpayment] = {}
    settlement_by_charge = {s.charge_id: s for s in settlements}

    cursor = 0
    for payment in ordered_payments:
        left = payment.amount
        if payment.kept > _ZERO:
            left -= payment.kept
            overpayments[payment.id] = Overpayment(
                charge_id=(
                    payment.kept_charge_id
                    if payment.kept_charge_id in settlement_by_charge
                    else None
                ),
                payment_id=payment.id,
                amount=payment.kept,
            )
            shown_on = settlement_by_charge.get(payment.kept_charge_id)
            if shown_on is not None:
                shown_on.overpaid += payment.kept
        while left > _ZERO and cursor < len(settlements):
            target = settlements[cursor]
            if target.remaining <= _ZERO:
                cursor += 1
                continue
            applied = min(left, target.remaining)
            target.allocated += applied
            target.applications.append(
                Application(
                    charge_id=target.charge_id,
                    payment_id=payment.id,
                    amount=applied,
                ),
            )
            left -= applied
        if left > _ZERO:
            unapplied[payment.id] = left

    return AllocationResult(
        settlements=settlements,
        unapplied=unapplied,
        overpayments=overpayments,
        paid_on={p.id: p.paid_on for p in payments},
    )
