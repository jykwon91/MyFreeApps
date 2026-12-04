"""Keeping a rent payment's extra as an overpayment, end to end through the services.

The worked example: a tenancy starting Oct 15 at $1,200 a month, so charges of
$658.06 (Oct 15-31, prorated), $1,200 (November) and $1,200 (December), paid
with $680 on Oct 15, $600 on Nov 6 and $600 on Nov 25.

By default the $21.94 the first payment pays past October spills into later
periods, and December shows $21.94 paid. When the landlord keeps it on October
instead, it settles nothing else and the tenant still owes December in full.

The choice is stored as the fixed amount the landlord was offered. Later
changes to other payments or charges never grow it; editing the payment itself
puts the choice on hold until it is made again.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from contextlib import ExitStack, asynccontextmanager
from decimal import Decimal
from unittest.mock import AsyncMock, patch

import pytest
from platform_shared.core.audit_actor import audit_actor
from platform_shared.db.models.audit_log import AuditLog
from platform_shared.testing.audited_write_case import assert_row_audited
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.rent.rent_kept_overpayment import RentKeptOverpayment
from app.models.transactions.transaction import Transaction
from app.repositories.rent import rent_kept_overpayment_repo
from app.schemas.rent.rent_ledger_response import RentLedgerResponse
from app.services.rent import (
    rent_ledger_service,
    rent_overpayment_service,
    rent_schedule_service,
)

ORG = uuid.uuid4()
USER = uuid.uuid4()
OTHER_USER = uuid.uuid4()
AS_OF = _dt.date(2026, 12, 4)

_UOW_TARGETS = (
    "app.services.rent.rent_ledger_service.unit_of_work",
    "app.services.rent.rent_schedule_service.unit_of_work",
    "app.services.rent.rent_overpayment_service.unit_of_work",
)


def _patched(db: AsyncSession) -> ExitStack:
    @asynccontextmanager
    async def fake_uow():
        yield db

    stack = ExitStack()
    for target in _UOW_TARGETS:
        stack.enter_context(patch(target, fake_uow))
    return stack


async def _tenant(db: AsyncSession, *, user_id: uuid.UUID = USER) -> uuid.UUID:
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=ORG, user_id=user_id, stage="lease_signed",
    )
    db.add(applicant)
    await db.flush()
    return applicant.id


async def _payment(
    db: AsyncSession,
    applicant_id: uuid.UUID,
    on: _dt.date,
    amount: str,
    *,
    category: str = "rental_revenue",
) -> Transaction:
    txn = Transaction(
        id=uuid.uuid4(),
        organization_id=ORG,
        user_id=USER,
        applicant_id=applicant_id,
        transaction_date=on,
        tax_year=on.year,
        amount=Decimal(amount),
        transaction_type="income",
        category=category,
        status="approved",
        payer_name="Avery Tenant",
    )
    db.add(txn)
    await db.flush()
    return txn


class Example:
    def __init__(
        self, applicant_id: uuid.UUID, first: Transaction, second: Transaction, third: Transaction,
    ) -> None:
        self.applicant_id = applicant_id
        self.first = first
        self.second = second
        self.third = third


async def _worked_example(db: AsyncSession) -> Example:
    applicant_id = await _tenant(db)
    with _patched(db):
        await rent_schedule_service.create_schedule(
            organization_id=ORG,
            user_id=USER,
            applicant_id=applicant_id,
            amount=Decimal("1200.00"),
            cadence="monthly",
            start_date=_dt.date(2026, 10, 15),
            today=AS_OF,
        )
    return Example(
        applicant_id,
        await _payment(db, applicant_id, _dt.date(2026, 10, 15), "680.00"),
        await _payment(db, applicant_id, _dt.date(2026, 11, 6), "600.00"),
        await _payment(db, applicant_id, _dt.date(2026, 11, 25), "600.00"),
    )


async def _ledger(db: AsyncSession, applicant_id: uuid.UUID) -> RentLedgerResponse:
    with _patched(db):
        return await rent_ledger_service.get_ledger(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id, as_of=AS_OF,
        )


async def _keep(
    db: AsyncSession,
    transaction_id: uuid.UUID,
    amount: str,
    *,
    user_id: uuid.UUID = USER,
    as_of: _dt.date = AS_OF,
) -> None:
    with _patched(db):
        await rent_overpayment_service.keep_overpayment(
            organization_id=ORG, user_id=user_id, transaction_id=transaction_id,
            as_of=as_of, kept_amount=Decimal(amount),
        )


async def _release(db: AsyncSession, transaction_id: uuid.UUID, *, user_id: uuid.UUID = USER) -> None:
    with _patched(db):
        await rent_overpayment_service.count_toward_later_rent(
            organization_id=ORG, user_id=user_id, transaction_id=transaction_id,
        )


async def _ledger_as_of(
    db: AsyncSession, applicant_id: uuid.UUID, as_of: _dt.date,
) -> RentLedgerResponse:
    with _patched(db):
        return await rent_ledger_service.get_ledger(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id, as_of=as_of,
        )


def _charges(ledger: RentLedgerResponse) -> dict[_dt.date, tuple[Decimal, Decimal]]:
    """Period start -> (allocated, overpaid)."""
    return {c.period_start: (c.allocated, c.overpaid) for c in ledger.charges}


def _payment_row(ledger: RentLedgerResponse, txn: Transaction):  # type: ignore[no-untyped-def]
    return next(p for p in ledger.payments if p.transaction_id == txn.id)


async def _choices(db: AsyncSession) -> list[RentKeptOverpayment]:
    return list((await db.execute(select(RentKeptOverpayment))).scalars().all())


async def _waive(db: AsyncSession, charge_id: uuid.UUID) -> None:
    with _patched(db):
        await rent_schedule_service.waive_charge(
            organization_id=ORG, user_id=USER, charge_id=charge_id, reason="Move-in week free",
        )


async def _charge_id(db: AsyncSession, applicant_id: uuid.UUID, period_start: _dt.date) -> uuid.UUID:
    ledger = await _ledger(db, applicant_id)
    return next(c.id for c in ledger.charges if c.period_start == period_start)


OCT = _dt.date(2026, 10, 15)
NOV = _dt.date(2026, 11, 1)
DEC = _dt.date(2026, 12, 1)


class TestWorkedExample:
    @pytest.mark.asyncio
    async def test_by_default_the_extra_rolls_into_december(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger) == {
            OCT: (Decimal("658.06"), Decimal("0.00")),
            NOV: (Decimal("1200.00"), Decimal("0.00")),
            DEC: (Decimal("21.94"), Decimal("0.00")),
        }
        assert ledger.balance == Decimal("1178.06")
        assert ledger.total_paid == Decimal("1880.00")
        assert ledger.kept_overpayment == Decimal("0.00")

    @pytest.mark.asyncio
    async def test_only_the_payment_that_overpays_its_own_charge_is_offered(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        ledger = await _ledger(db, ex.applicant_id)

        assert _payment_row(ledger, ex.first).keepable_overpayment == Decimal("21.94")
        assert _payment_row(ledger, ex.second).keepable_overpayment == Decimal("0.00")
        # The Nov 25 $600 reaches December only because the $680 already put
        # $21.94 into November; keeping it would leave November short.
        assert _payment_row(ledger, ex.third).keepable_overpayment == Decimal("0.00")
        with pytest.raises(rent_overpayment_service.NothingToKeepError):
            await _keep(db, ex.third.id, "21.94")
        assert await _choices(db) == []

    @pytest.mark.asyncio
    async def test_kept_extra_stays_on_october_and_december_is_owed_in_full(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger) == {
            OCT: (Decimal("658.06"), Decimal("21.94")),
            NOV: (Decimal("1200.00"), Decimal("0.00")),
            DEC: (Decimal("0.00"), Decimal("0.00")),
        }
        statuses = {c.period_start: c.status for c in ledger.charges}
        assert statuses[OCT] == "paid"
        assert statuses[NOV] == "paid"
        assert ledger.balance == Decimal("1200.00")
        assert ledger.total_charged == Decimal("3058.06")
        assert ledger.total_paid == Decimal("1880.00")
        assert ledger.kept_overpayment == Decimal("21.94")
        assert ledger.unapplied_credit == Decimal("0.00")
        assert ledger.total_charged - (ledger.total_paid - ledger.kept_overpayment) == ledger.balance

        first = _payment_row(ledger, ex.first)
        assert first.keeps_overpayment
        assert first.overpaid == Decimal("21.94")
        assert not first.keep_choice_outdated
        assert first.applied_to == ["Oct 15 – Oct 31, 2026"]
        assert first.keepable_overpayment == Decimal("0.00")
        assert _payment_row(ledger, ex.third).keepable_overpayment == Decimal("0.00")

        [choice] = await _choices(db)
        assert choice.kept_amount == Decimal("21.94")
        assert choice.payment_amount == Decimal("680.00")
        assert choice.charge_id == await _charge_id(db, ex.applicant_id, OCT)

    @pytest.mark.asyncio
    async def test_the_bookkeeping_transaction_is_untouched(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await db.refresh(ex.first)
        before = ex.first.updated_at
        await _keep(db, ex.first.id, "21.94")
        await db.refresh(ex.first)

        assert ex.first.amount == Decimal("680.00")
        assert ex.first.updated_at == before

    @pytest.mark.asyncio
    async def test_counting_it_toward_later_rent_restores_the_default(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        await _release(db, ex.first.id)
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger)[DEC] == (Decimal("21.94"), Decimal("0.00"))
        assert ledger.balance == Decimal("1178.06")
        first = _payment_row(ledger, ex.first)
        assert not first.keeps_overpayment
        assert first.keepable_overpayment == Decimal("21.94")
        # Releasing twice is harmless.
        await _release(db, ex.first.id)

    @pytest.mark.asyncio
    async def test_keeping_twice_stores_one_choice(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        await _keep(db, ex.first.id, "21.94")

        assert len(await _choices(db)) == 1

    @pytest.mark.asyncio
    async def test_an_amount_the_ledger_no_longer_offers_is_refused(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        with pytest.raises(rent_overpayment_service.KeptAmountChangedError):
            await _keep(db, ex.first.id, "20.00")
        assert await _choices(db) == []


async def _two_month_tenancy(db: AsyncSession) -> tuple[uuid.UUID, Transaction, Transaction]:
    """October and November at $1,500. A pays October; B pays November and
    $1,500 more, which the landlord keeps on November."""
    applicant_id = await _tenant(db)
    with _patched(db):
        await rent_schedule_service.create_schedule(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
            amount=Decimal("1500.00"), cadence="monthly",
            start_date=_dt.date(2026, 10, 1), end_date=_dt.date(2026, 11, 30), today=AS_OF,
        )
    a = await _payment(db, applicant_id, _dt.date(2026, 10, 1), "1500.00")
    b = await _payment(db, applicant_id, _dt.date(2026, 10, 20), "3000.00")
    return applicant_id, a, b


class TestTheKeptAmountIsFixed:
    @pytest.mark.asyncio
    async def test_an_earlier_fee_is_owed_by_itself(self, db: AsyncSession) -> None:
        applicant_id, _a, b = await _two_month_tenancy(db)
        await _keep(db, b.id, "1500.00")
        assert (await _ledger(db, applicant_id)).balance == Decimal("0.00")

        with _patched(db):
            await rent_schedule_service.add_charge(
                organization_id=ORG, user_id=USER, applicant_id=applicant_id,
                amount=Decimal("50.00"), due_date=_dt.date(2026, 10, 10), charge_type="late_fee",
            )
        ledger = await _ledger(db, applicant_id)

        assert ledger.kept_overpayment == Decimal("1500.00")
        assert ledger.balance == Decimal("50.00")
        assert _payment_row(ledger, b).overpaid == Decimal("1500.00")

    @pytest.mark.asyncio
    async def test_an_earlier_payment_edited_down_owes_the_difference(
        self, db: AsyncSession,
    ) -> None:
        applicant_id, a, b = await _two_month_tenancy(db)
        await _keep(db, b.id, "1500.00")
        a.amount = Decimal("1490.00")
        await db.flush()
        ledger = await _ledger(db, applicant_id)

        assert ledger.kept_overpayment == Decimal("1500.00")
        assert ledger.balance == Decimal("10.00")
        assert not _payment_row(ledger, b).keep_choice_outdated

    @pytest.mark.asyncio
    async def test_unwaiving_an_earlier_charge_owes_that_charge(self, db: AsyncSession) -> None:
        applicant_id = await _tenant(db)
        with _patched(db):
            await rent_schedule_service.create_schedule(
                organization_id=ORG, user_id=USER, applicant_id=applicant_id,
                amount=Decimal("1500.00"), cadence="monthly",
                start_date=_dt.date(2026, 10, 1), end_date=_dt.date(2026, 11, 30), today=AS_OF,
            )
        october = await _charge_id(db, applicant_id, _dt.date(2026, 10, 1))
        await _waive(db, october)
        b = await _payment(db, applicant_id, _dt.date(2026, 10, 20), "3000.00")
        assert _payment_row(await _ledger(db, applicant_id), b).keepable_overpayment == Decimal("1500.00")
        await _keep(db, b.id, "1500.00")

        with _patched(db):
            await rent_schedule_service.unwaive_charge(
                organization_id=ORG, user_id=USER, charge_id=october,
            )
        ledger = await _ledger(db, applicant_id)

        assert ledger.kept_overpayment == Decimal("1500.00")
        assert _charges(ledger) == {
            _dt.date(2026, 10, 1): (Decimal("1500.00"), Decimal("0.00")),
            _dt.date(2026, 11, 1): (Decimal("0.00"), Decimal("1500.00")),
        }
        assert ledger.balance == Decimal("1500.00")


async def _schedule(
    db: AsyncSession, applicant_id: uuid.UUID, start: _dt.date, end: _dt.date,
) -> None:
    with _patched(db):
        await rent_schedule_service.create_schedule(
            organization_id=ORG, user_id=USER, applicant_id=applicant_id,
            amount=Decimal("1500.00"), cadence="monthly",
            start_date=start, end_date=end, today=AS_OF,
        )


async def _refused(db: AsyncSession, payment: Transaction, amount: str) -> None:
    with pytest.raises(rent_overpayment_service.NothingToKeepError):
        await _keep(db, payment.id, amount)


class TestCatchUpIsNeverAnOverpayment:
    """Money on a charge already due when the payment came in is rent owed."""

    @pytest.mark.asyncio
    async def test_a_late_payment_that_catches_up_is_not_offered_and_cannot_be_kept(
        self, db: AsyncSession,
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id, _dt.date(2026, 1, 1), _dt.date(2026, 2, 28))
        await _payment(db, applicant_id, _dt.date(2026, 1, 5), "1400.00")
        p1 = await _payment(db, applicant_id, _dt.date(2026, 2, 3), "1600.00")
        ledger = await _ledger(db, applicant_id)

        assert _payment_row(ledger, p1).keepable_overpayment == Decimal("0.00")
        assert ledger.balance == Decimal("0.00")
        await _refused(db, p1, "1500.00")
        await _refused(db, p1, "100.00")
        assert await _choices(db) == []

    @pytest.mark.asyncio
    async def test_a_fee_paid_with_the_rent_is_not_offered_and_cannot_be_kept(
        self, db: AsyncSession,
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id, _dt.date(2026, 10, 1), _dt.date(2026, 11, 30))
        with _patched(db):
            await rent_schedule_service.add_charge(
                organization_id=ORG, user_id=USER, applicant_id=applicant_id,
                amount=Decimal("50.00"), due_date=_dt.date(2026, 10, 5), charge_type="late_fee",
            )
        paid = await _payment(db, applicant_id, _dt.date(2026, 10, 10), "1550.00")

        assert _payment_row(await _ledger(db, applicant_id), paid).keepable_overpayment == Decimal("0.00")
        await _refused(db, paid, "50.00")
        assert await _choices(db) == []

    @pytest.mark.asyncio
    async def test_a_weekly_payer_finishing_last_month_is_not_offered_and_cannot_be_kept(
        self, db: AsyncSession,
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id, _dt.date(2026, 8, 1), _dt.date(2026, 9, 30))
        for day in (3, 10, 17, 24):
            await _payment(db, applicant_id, _dt.date(2026, 8, day), "370.00")
        catch_up = await _payment(db, applicant_id, _dt.date(2026, 9, 7), "370.00")

        assert _payment_row(await _ledger(db, applicant_id), catch_up).keepable_overpayment == Decimal("0.00")
        await _refused(db, catch_up, "350.00")
        assert await _choices(db) == []

    @pytest.mark.asyncio
    async def test_keep_again_after_an_edit_never_offers_money_already_due(
        self, db: AsyncSession,
    ) -> None:
        applicant_id = await _tenant(db)
        await _schedule(db, applicant_id, _dt.date(2026, 1, 1), _dt.date(2026, 3, 31))
        await _payment(db, applicant_id, _dt.date(2026, 1, 5), "1400.00")
        # $100 for January, February (due), and March paid ahead.
        p1 = await _payment(db, applicant_id, _dt.date(2026, 2, 3), "3100.00")
        assert _payment_row(await _ledger(db, applicant_id), p1).keepable_overpayment == Decimal("1500.00")
        await _keep(db, p1.id, "1500.00")

        # Edited down to cover only what was due: on hold, nothing to keep again.
        p1.amount = Decimal("1600.00")
        await db.flush()
        row = _payment_row(await _ledger(db, applicant_id), p1)
        assert row.keep_choice_outdated
        assert row.keepable_overpayment == Decimal("0.00")
        await _refused(db, p1, "1500.00")

        # Edited to $100 past what was due: only that $100 is offered.
        p1.amount = Decimal("1700.00")
        await db.flush()
        assert _payment_row(await _ledger(db, applicant_id), p1).keepable_overpayment == Decimal("100.00")
        await _keep(db, p1.id, "100.00")
        ledger = await _ledger(db, applicant_id)
        charges = {c.period_start: c.allocated for c in ledger.charges}
        assert charges[_dt.date(2026, 1, 1)] == Decimal("1500.00")
        assert charges[_dt.date(2026, 2, 1)] == Decimal("1500.00")
        assert charges[_dt.date(2026, 3, 1)] == Decimal("0.00")
        assert ledger.balance == Decimal("1500.00")


class TestWhenThePaymentOrChargeChanges:
    @pytest.mark.asyncio
    async def test_editing_the_kept_payment_puts_the_choice_on_hold_but_keeps_it_visible(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ex.first.amount = Decimal("700.00")
        await db.flush()
        ledger = await _ledger(db, ex.applicant_id)

        first = _payment_row(ledger, ex.first)
        assert first.keeps_overpayment
        assert first.keep_choice_outdated
        assert first.overpaid == Decimal("0.00")
        # The extra spills by default again and is offered anew at its new size.
        assert first.keepable_overpayment == Decimal("41.94")
        assert ledger.kept_overpayment == Decimal("0.00")
        assert ledger.balance == Decimal("1158.06")

        await _keep(db, ex.first.id, "41.94")
        ledger = await _ledger(db, ex.applicant_id)
        first = _payment_row(ledger, ex.first)
        assert not first.keep_choice_outdated
        assert first.overpaid == Decimal("41.94")
        assert ledger.balance == Decimal("1200.00")
        [choice] = await _choices(db)
        assert (choice.kept_amount, choice.payment_amount) == (Decimal("41.94"), Decimal("700.00"))

    @pytest.mark.asyncio
    async def test_an_on_hold_choice_with_nothing_to_offer_can_still_be_undone(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ex.first.amount = Decimal("658.06")
        await db.flush()
        first = _payment_row(await _ledger(db, ex.applicant_id), ex.first)

        assert first.keeps_overpayment
        assert first.keep_choice_outdated
        assert first.keepable_overpayment == Decimal("0.00")
        await _release(db, ex.first.id)
        assert await _choices(db) == []

    @pytest.mark.asyncio
    async def test_redated_payment_still_sets_aside_the_same_amount(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ex.first.transaction_date = _dt.date(2026, 11, 30)
        await db.flush()
        ledger = await _ledger(db, ex.applicant_id)

        # Still shown on October, where it was kept.
        assert _charges(ledger) == {
            OCT: (Decimal("658.06"), Decimal("21.94")),
            NOV: (Decimal("1200.00"), Decimal("0.00")),
            DEC: (Decimal("0.00"), Decimal("0.00")),
        }
        assert ledger.balance == Decimal("1200.00")

    @pytest.mark.asyncio
    async def test_waiving_the_charge_it_was_kept_on_leaves_it_set_aside_and_undoable(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        await _waive(db, await _charge_id(db, ex.applicant_id, OCT))
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger) == {
            OCT: (Decimal("0.00"), Decimal("21.94")),
            NOV: (Decimal("1200.00"), Decimal("0.00")),
            DEC: (Decimal("658.06"), Decimal("0.00")),
        }
        first = _payment_row(ledger, ex.first)
        assert first.keeps_overpayment
        assert first.overpaid == Decimal("21.94")
        assert ledger.balance == Decimal("541.94")

        await _release(db, ex.first.id)
        assert (await _ledger(db, ex.applicant_id)).balance == Decimal("520.00")

    @pytest.mark.asyncio
    async def test_a_removed_charge_leaves_the_amount_set_aside_and_never_credit(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        with _patched(db):
            await rent_schedule_service.delete_charge(
                organization_id=ORG, user_id=USER,
                charge_id=await _charge_id(db, ex.applicant_id, OCT),
            )

        # The schedule writes October again as a new charge; the choice still
        # points at the removed one, so the amount shows on the payment only.
        ledger = await _ledger(db, ex.applicant_id)
        assert _charges(ledger)[OCT] == (Decimal("658.06"), Decimal("0.00"))
        assert ledger.balance == Decimal("1200.00")
        assert ledger.kept_overpayment == Decimal("21.94")
        assert ledger.unapplied_credit == Decimal("0.00")
        assert _payment_row(ledger, ex.first).overpaid == Decimal("21.94")

    @pytest.mark.asyncio
    async def test_deleted_payment_leaves_the_ledger_and_returns_with_its_choice(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ex.first.deleted_at = _dt.datetime(2026, 12, 2, tzinfo=_dt.UTC)
        await db.flush()

        ledger = await _ledger(db, ex.applicant_id)
        assert ex.first.id not in {p.transaction_id for p in ledger.payments}
        assert ledger.kept_overpayment == Decimal("0.00")
        assert ledger.balance == Decimal("1858.06")

        ex.first.deleted_at = None
        await db.flush()
        ledger = await _ledger(db, ex.applicant_id)
        assert ledger.kept_overpayment == Decimal("21.94")

    @pytest.mark.asyncio
    async def test_reattributed_payment_does_not_carry_the_choice_to_another_tenant(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        other = await _tenant(db)
        ex.first.applicant_id = other
        await db.flush()

        original = await _ledger(db, ex.applicant_id)
        assert ex.first.id not in {p.transaction_id for p in original.payments}
        assert original.kept_overpayment == Decimal("0.00")

        moved = _payment_row(await _ledger(db, other), ex.first)
        assert not moved.keeps_overpayment
        assert moved.overpaid == Decimal("0.00")


class TestPastDateViews:
    """Kept money never counts as credit, whatever date the ledger is read as of."""

    @pytest.mark.asyncio
    async def test_before_december_the_kept_extra_is_not_credit(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        default = await _ledger_as_of(db, ex.applicant_id, _dt.date(2026, 11, 5))
        assert default.unapplied_credit == Decimal("21.94")
        assert default.balance == Decimal("-21.94")

        await _keep(db, ex.first.id, "21.94")
        kept = await _ledger_as_of(db, ex.applicant_id, _dt.date(2026, 11, 5))

        assert kept.unapplied_credit == Decimal("0.00")
        assert kept.kept_overpayment == Decimal("21.94")
        assert kept.balance == Decimal("0.00")

    @pytest.mark.asyncio
    async def test_october_only_view_counts_the_later_payments_but_not_the_kept_extra(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id, "21.94")
        ledger = await _ledger_as_of(db, ex.applicant_id, _dt.date(2026, 10, 20))

        assert _charges(ledger) == {OCT: (Decimal("658.06"), Decimal("21.94"))}
        assert ledger.unapplied_credit == Decimal("1200.00")
        assert ledger.balance == Decimal("-1200.00")

    @pytest.mark.asyncio
    async def test_kept_on_a_charge_outside_the_view_is_still_set_aside(
        self, db: AsyncSession,
    ) -> None:
        applicant_id, _a, b = await _two_month_tenancy(db)
        await _keep(db, b.id, "1500.00")
        ledger = await _ledger_as_of(db, applicant_id, _dt.date(2026, 10, 25))

        assert list(_charges(ledger)) == [_dt.date(2026, 10, 1)]
        assert ledger.kept_overpayment == Decimal("1500.00")
        assert ledger.unapplied_credit == Decimal("1500.00")
        assert ledger.balance == Decimal("-1500.00")

    @pytest.mark.asyncio
    async def test_keeping_uses_the_view_the_host_chose_from(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        # As of Oct 20 the $680 lands on October and $21.94 goes to credit.
        past = await _ledger_as_of(db, ex.applicant_id, _dt.date(2026, 10, 20))
        assert _payment_row(past, ex.first).keepable_overpayment == Decimal("21.94")
        await _keep(db, ex.first.id, "21.94", as_of=_dt.date(2026, 10, 20))

        assert (await _ledger(db, ex.applicant_id)).balance == Decimal("1200.00")


class TestWhoCanChoose:
    @pytest.mark.asyncio
    async def test_a_deposit_is_not_a_rent_payment(self, db: AsyncSession) -> None:
        applicant_id = await _tenant(db)
        deposit = await _payment(
            db, applicant_id, _dt.date(2026, 10, 1), "1200.00", category="security_deposit",
        )
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _keep(db, deposit.id, "1.00")

    @pytest.mark.asyncio
    async def test_another_members_tenant_reads_as_not_found(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _keep(db, ex.first.id, "21.94", user_id=OTHER_USER)
        await _keep(db, ex.first.id, "21.94")
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _release(db, ex.first.id, user_id=OTHER_USER)
        assert await _choices(db) != []


async def _save(
    db: AsyncSession, ex: Example, *, kept: str, applicant_id: uuid.UUID | None = None,
) -> RentKeptOverpayment:
    return await rent_kept_overpayment_repo.save(
        db, user_id=USER, organization_id=ORG,
        applicant_id=applicant_id or ex.applicant_id, transaction_id=ex.first.id,
        kept_amount=Decimal(kept), payment_amount=Decimal("680.00"),
        charge_id=await _charge_id(db, ex.applicant_id, OCT),
    )


@pytest.mark.usefixtures("audit_listeners")
class TestSavingTheChoice:
    @pytest.mark.asyncio
    async def test_keeping_changing_and_releasing_are_audited(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        with audit_actor(USER):
            row = await _save(db, ex, kept="21.94")
        await assert_row_audited(
            db, row, operation="INSERT",
            fields=frozenset({"transaction_id", "kept_amount", "payment_amount", "charge_id"}),
            actor=USER,
        )

        with audit_actor(USER):
            await _save(db, ex, kept="20.00")
            await rent_kept_overpayment_repo.release(db, row=row)
        await db.flush()
        logs = (
            await db.execute(
                select(AuditLog).where(AuditLog.table_name == "rent_kept_overpayments"),
            )
        ).scalars().all()
        assert {log.operation for log in logs} == {"INSERT", "UPDATE", "DELETE"}
        assert "kept_amount" in {log.field_name for log in logs if log.operation == "UPDATE"}

    @pytest.mark.asyncio
    async def test_a_racing_first_keep_updates_the_winners_row_instead_of_failing(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        with audit_actor(USER):
            await _save(db, ex, kept="21.94")
        await db.flush()

        # The losing request looked before the winner's insert landed, so it
        # saw no row and inserts one too; the unique constraint rejects it.
        real_get = rent_kept_overpayment_repo.get_for_transaction
        lookups = AsyncMock(side_effect=[None, await real_get(
            db, organization_id=ORG, transaction_id=ex.first.id,
        )])
        with patch.object(rent_kept_overpayment_repo, "get_for_transaction", lookups), audit_actor(USER):
            row = await _save(db, ex, kept="20.00")
        await db.flush()

        [stored] = await _choices(db)
        assert stored.id == row.id
        assert stored.kept_amount == Decimal("20.00")
        updates = (
            await db.execute(
                select(AuditLog).where(
                    AuditLog.table_name == "rent_kept_overpayments",
                    AuditLog.operation == "UPDATE",
                    AuditLog.field_name == "kept_amount",
                ),
            )
        ).scalars().all()
        assert len(updates) == 1

    @pytest.mark.asyncio
    async def test_saving_under_another_tenant_moves_the_one_choice(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await _save(db, ex, kept="21.94")
        other = await _tenant(db)
        await _save(db, ex, kept="21.94", applicant_id=other)

        assert [(r.transaction_id, r.applicant_id) for r in await _choices(db)] == [
            (ex.first.id, other),
        ]
