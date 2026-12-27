"""Every path that re-files a payment under another house also moves its unsent receipt, on the real database.

The receipt's lease and period follow the house the payment is filed under, so a path that
changes ``Transaction.property_id`` must go through ``refresh_open_receipt`` like ``apply_split`` and
``update_transaction`` do: a payee rule filing the row, a property correction re-filing past payments of
the same payee and address, and the admin bulk reassign. A receipt a send already claimed keeps what it
is sending. Needs Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise.
"""
import datetime as dt
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.classification.classification_rule import ClassificationRule
from app.models.transactions.transaction import Transaction
from app.services.classification import rule_actions, rule_learning_service
from app.services.system import db_admin_service
from app.schemas.system.db_admin import BulkPropertyReassignRequest
from tests.receipt_postgres_support import PAID, SETTLED, Seeded, open_seeded, receipt_of as _receipt, settle
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres

_VENDOR = "Sam Rivera"
_ADDRESS = "6732 Peerless St"


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        ws = seeded_payment.ws
        async with ws.sessions() as db, db.begin():
            await db.execute(update(Transaction).where(Transaction.id == seeded_payment.transaction_id).values(
                vendor=_VENDOR, address=_ADDRESS, extraction_id=ws.extraction_id,
            ))
        yield seeded_payment


def _rule(seeded: Seeded) -> ClassificationRule:
    ws = seeded.ws
    return ClassificationRule(
        id=uuid.uuid4(), organization_id=ws.org_id, created_by=ws.user_id, match_type="vendor",
        match_pattern=_VENDOR, category="rental_revenue", property_id=ws.new_house, source="user_correction",
        is_active=True, times_applied=0,
    )


async def _expect(seeded: Seeded, lease_id: uuid.UUID, status: str = "pending") -> None:
    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.signed_lease_id) == (status, lease_id)
    if status != "pending":
        assert (receipt.period_start_date, receipt.period_end_date) == (PAID, dt.date(2026, 7, 15))


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [None, *SETTLED])
async def test_a_payee_rule_that_files_the_payment_moves_its_receipt(seeded: Seeded, state: str | None) -> None:
    ws = seeded.ws
    if state is not None:
        await settle(seeded, state)

    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        assert await rule_actions.file_by_rule(db, txn, _rule(seeded))

    if state is None:
        await _expect(seeded, seeded.later_lease)
    else:
        await _expect(seeded, seeded.earlier_lease, state)


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [None, *SETTLED])
async def test_a_property_correction_that_re_files_past_payments_moves_their_receipts(
    seeded: Seeded, state: str | None,
) -> None:
    ws = seeded.ws
    other_id = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        original = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        corrected = Transaction(
            id=other_id, organization_id=ws.org_id, user_id=ws.user_id, transaction_date=original.transaction_date,
            tax_year=2026, amount=original.amount, transaction_type="income", category="rental_revenue",
            status="approved", is_manual=False, vendor=_VENDOR, address=_ADDRESS, property_id=ws.new_house,
        )
        db.add(corrected)
    if state is not None:
        await settle(seeded, state)

    async with ws.sessions() as db, db.begin():
        corrected = (await db.execute(select(Transaction).where(Transaction.id == other_id))).scalar_one()
        count = await rule_learning_service.learn_from_property_correction(db, ws.org_id, ws.user_id, corrected)

    assert count == 1
    if state is None:
        await _expect(seeded, seeded.later_lease)
    else:
        await _expect(seeded, seeded.earlier_lease, state)


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [None, *SETTLED])
async def test_the_admin_bulk_reassign_moves_the_receipts_of_the_rows_it_updates(
    seeded: Seeded, state: str | None,
) -> None:
    ws = seeded.ws
    if state is not None:
        await settle(seeded, state)
    body = BulkPropertyReassignRequest(
        organization_id=ws.org_id, vendor="rivera", filename_pattern="centerpoint-aug", target_property_id=ws.new_house,
    )

    @asynccontextmanager
    async def unit_of_work() -> AsyncIterator[AsyncSession]:
        async with ws.sessions() as db, db.begin():
            yield db

    with patch.object(db_admin_service, "unit_of_work", unit_of_work):
        result = await db_admin_service.reassign_property(body)

    assert result.updated == 1
    if state is None:
        await _expect(seeded, seeded.later_lease)
    else:
        await _expect(seeded, seeded.earlier_lease, state)
