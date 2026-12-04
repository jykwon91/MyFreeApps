"""Keeping a rent payment's extra as an overpayment, end to end through the services.

The worked example: a tenancy starting Oct 15 at $1,200 a month, so charges of
$658.06 (Oct 15-31, prorated), $1,200 (November) and $1,200 (December), paid
with $680 on Oct 15, $600 on Nov 6 and $600 on Nov 25.

By default the $21.94 the first payment pays past October spills into later
periods, and December shows $21.94 paid. When the landlord keeps it on October
instead, it settles nothing else and the tenant still owes December in full.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from contextlib import ExitStack, asynccontextmanager
from decimal import Decimal
from unittest.mock import patch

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


async def _keep(db: AsyncSession, transaction_id: uuid.UUID, *, user_id: uuid.UUID = USER) -> None:
    with _patched(db):
        await rent_overpayment_service.keep_overpayment(
            organization_id=ORG, user_id=user_id, transaction_id=transaction_id,
        )


async def _release(db: AsyncSession, transaction_id: uuid.UUID, *, user_id: uuid.UUID = USER) -> None:
    with _patched(db):
        await rent_overpayment_service.count_toward_later_rent(
            organization_id=ORG, user_id=user_id, transaction_id=transaction_id,
        )


def _charges(ledger: RentLedgerResponse) -> dict[_dt.date, tuple[Decimal, Decimal]]:
    """Period start -> (allocated, overpaid)."""
    return {c.period_start: (c.allocated, c.overpaid) for c in ledger.charges}


def _payment_row(ledger: RentLedgerResponse, txn: Transaction):  # type: ignore[no-untyped-def]
    return next(p for p in ledger.payments if p.transaction_id == txn.id)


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
        # Offered only where keeping the extra would change something.
        assert _payment_row(ledger, ex.first).can_keep_overpayment
        assert not _payment_row(ledger, ex.second).can_keep_overpayment
        assert _payment_row(ledger, ex.third).can_keep_overpayment

    @pytest.mark.asyncio
    async def test_kept_extra_stays_on_october_and_december_is_owed_in_full(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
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
        # Everything received still shows, with the kept part named.
        assert ledger.total_paid == Decimal("1880.00")
        assert ledger.kept_overpayment == Decimal("21.94")
        assert ledger.unapplied_credit == Decimal("0.00")
        assert ledger.total_charged - (ledger.total_paid - ledger.kept_overpayment) == ledger.balance

        first = _payment_row(ledger, ex.first)
        assert first.keeps_overpayment
        assert first.overpaid == Decimal("21.94")
        assert first.applied_to == ["Oct 15 – Oct 31, 2026"]
        assert not first.can_keep_overpayment
        assert not _payment_row(ledger, ex.third).can_keep_overpayment

    @pytest.mark.asyncio
    async def test_the_bookkeeping_transaction_is_untouched(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await db.refresh(ex.first)
        before = ex.first.updated_at
        await _keep(db, ex.first.id)
        await db.refresh(ex.first)

        assert ex.first.amount == Decimal("680.00")
        assert ex.first.updated_at == before

    @pytest.mark.asyncio
    async def test_counting_it_toward_later_rent_restores_the_default(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
        await _release(db, ex.first.id)
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger)[DEC] == (Decimal("21.94"), Decimal("0.00"))
        assert ledger.balance == Decimal("1178.06")
        assert not _payment_row(ledger, ex.first).keeps_overpayment
        assert _payment_row(ledger, ex.first).can_keep_overpayment
        # Releasing twice is harmless.
        await _release(db, ex.first.id)

    @pytest.mark.asyncio
    async def test_keeping_twice_stores_one_choice(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
        await _keep(db, ex.first.id)

        rows = (await db.execute(select(RentKeptOverpayment))).scalars().all()
        assert len(rows) == 1


class TestWhenThePaymentOrChargeChanges:
    @pytest.mark.asyncio
    async def test_payment_edited_down_to_the_charge_keeps_nothing(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
        ex.first.amount = Decimal("658.06")
        await db.flush()
        ledger = await _ledger(db, ex.applicant_id)

        first = _payment_row(ledger, ex.first)
        assert first.keeps_overpayment
        assert first.overpaid == Decimal("0.00")
        assert not first.can_keep_overpayment
        assert ledger.kept_overpayment == Decimal("0.00")
        assert ledger.balance == Decimal("1200.00")

    @pytest.mark.asyncio
    async def test_redated_payment_keeps_its_extra_on_the_charge_it_now_lands_on(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
        # After both $600s: they fill October and start November, so the $680
        # lands on November, fills it, and keeps the rest there.
        ex.first.transaction_date = _dt.date(2026, 11, 30)
        await db.flush()
        ledger = await _ledger(db, ex.applicant_id)

        assert _charges(ledger) == {
            OCT: (Decimal("658.06"), Decimal("0.00")),
            NOV: (Decimal("1200.00"), Decimal("21.94")),
            DEC: (Decimal("0.00"), Decimal("0.00")),
        }
        assert ledger.balance == Decimal("1200.00")

    @pytest.mark.asyncio
    async def test_waiving_the_first_charge_moves_the_payment_on_without_keeping_anything(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
        october = next(c for c in (await _ledger(db, ex.applicant_id)).charges if c.period_start == OCT)
        with _patched(db):
            await rent_schedule_service.waive_charge(
                organization_id=ORG, user_id=USER, charge_id=october.id, reason="Move-in week free",
            )
        ledger = await _ledger(db, ex.applicant_id)

        # $680 now lands on November, which it does not overpay.
        assert _charges(ledger) == {
            OCT: (Decimal("0.00"), Decimal("0.00")),
            NOV: (Decimal("1200.00"), Decimal("0.00")),
            DEC: (Decimal("680.00"), Decimal("0.00")),
        }
        assert _payment_row(ledger, ex.first).keeps_overpayment
        assert ledger.kept_overpayment == Decimal("0.00")
        assert ledger.balance == Decimal("520.00")

    @pytest.mark.asyncio
    async def test_deleted_payment_leaves_the_ledger_and_returns_with_its_choice(
        self, db: AsyncSession,
    ) -> None:
        ex = await _worked_example(db)
        await _keep(db, ex.first.id)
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
        await _keep(db, ex.first.id)
        other = await _tenant(db)
        ex.first.applicant_id = other
        await db.flush()

        original = await _ledger(db, ex.applicant_id)
        assert ex.first.id not in {p.transaction_id for p in original.payments}
        assert original.kept_overpayment == Decimal("0.00")

        moved = await _ledger(db, other)
        assert not _payment_row(moved, ex.first).keeps_overpayment

        # Keeping it under the new tenant moves the one stored choice there.
        await _keep(db, ex.first.id)
        rows = (await db.execute(select(RentKeptOverpayment))).scalars().all()
        assert [(r.transaction_id, r.applicant_id) for r in rows] == [(ex.first.id, other)]


class TestWhoCanChoose:
    @pytest.mark.asyncio
    async def test_a_deposit_is_not_a_rent_payment(self, db: AsyncSession) -> None:
        applicant_id = await _tenant(db)
        deposit = await _payment(
            db, applicant_id, _dt.date(2026, 10, 1), "1200.00", category="security_deposit",
        )
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _keep(db, deposit.id)

    @pytest.mark.asyncio
    async def test_another_members_tenant_reads_as_not_found(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _keep(db, ex.first.id, user_id=OTHER_USER)
        await _keep(db, ex.first.id)
        with pytest.raises(rent_overpayment_service.RentPaymentNotFoundError):
            await _release(db, ex.first.id, user_id=OTHER_USER)
        assert (await db.execute(select(RentKeptOverpayment))).scalars().all() != []


@pytest.mark.usefixtures("audit_listeners")
class TestAudited:
    @pytest.mark.asyncio
    async def test_keeping_and_releasing_are_audited(self, db: AsyncSession) -> None:
        ex = await _worked_example(db)
        with audit_actor(USER):
            row = await rent_kept_overpayment_repo.keep(
                db, user_id=USER, organization_id=ORG,
                applicant_id=ex.applicant_id, transaction_id=ex.first.id,
            )
        await assert_row_audited(
            db, row, operation="INSERT", fields=frozenset({"transaction_id"}), actor=USER,
        )

        with audit_actor(USER):
            await rent_kept_overpayment_repo.release(db, row=row)
        await db.flush()
        operations = {
            log.operation
            for log in (
                await db.execute(
                    select(AuditLog).where(AuditLog.table_name == "rent_kept_overpayments"),
                )
            ).scalars().all()
        }
        assert operations == {"INSERT", "DELETE"}
