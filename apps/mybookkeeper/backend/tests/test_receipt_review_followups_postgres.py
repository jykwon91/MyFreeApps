"""Receipt refresh details a review found, on the real database.

Leases are read as the receipt's user, whoever edited the payment; a claimed receipt released after a
tenant change keeps the new tenant; a payee rule that splits a payment refreshes its receipt; the
admin reassign hands the refresh only rows that have a pending receipt. Needs Postgres:
``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with ``alembic upgrade head``.
"""
import uuid
from collections.abc import AsyncIterator
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.classification.classification_rule import ClassificationRule
from app.models.classification.classification_rule_split_property import ClassificationRuleSplitProperty
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import db_admin_repo
from app.services.classification import rule_actions
from app.services.leases import receipt_refresh
from app.services.leases.receipt_refresh import realign_claimed_receipt, refresh_open_receipt
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH
from tests.receipt_postgres_support import Seeded, add_second_tenant, claim, open_seeded, receipt_of as _receipt
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


async def _txn(db: AsyncSession, seeded: Seeded) -> Transaction:
    return (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()


@pytest.mark.asyncio
async def test_the_refresh_reads_leases_as_the_receipts_user_not_the_edited_payments_owner(seeded: Seeded) -> None:
    """A teammate's payment whose owner holds no lease still gets the lease of the user the receipt sends as."""
    ws = seeded.ws
    owner = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(User(
            id=owner, email=f"pg-{uuid.uuid4().hex[:8]}@example.com", hashed_password=TEST_ACCOUNT_PASSWORD_HASH,
            is_active=True, is_superuser=False, is_verified=True, totp_enabled=False,
        ))
        await db.flush()
        txn = await _txn(db, seeded)
        txn.user_id = owner
        txn.property_id = ws.new_house
        await db.flush()
        await refresh_open_receipt(db, txn=txn, organization_id=ws.org_id)

    try:
        receipt = await _receipt(seeded)
        assert (receipt.user_id, receipt.signed_lease_id) == (ws.user_id, seeded.later_lease)
    finally:
        async with ws.sessions() as db, db.begin():
            await db.execute(update(Transaction).where(Transaction.id == seeded.transaction_id).values(user_id=ws.user_id))
            await db.execute(delete(User).where(User.id == owner))


@pytest.mark.asyncio
async def test_a_receipt_claimed_during_a_tenant_change_then_released_keeps_the_new_tenant(seeded: Seeded) -> None:
    ws = seeded.ws
    other = await add_second_tenant(seeded)
    claimed = await claim(seeded)
    assert claimed is not None

    async with ws.sessions() as db, db.begin():
        txn = await _txn(db, seeded)
        txn.applicant_id = other.applicant_id
        await db.flush()
        assert await realign_claimed_receipt(db, txn=txn, claimed=claimed, user_id=ws.user_id, organization_id=ws.org_id)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.applicant_id, receipt.signed_lease_id) == (
        "sending", other.applicant_id, other.lease_id,
    )


@pytest.mark.asyncio
async def test_a_payee_rule_that_splits_the_payment_refreshes_its_receipt(seeded: Seeded) -> None:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        db.add(ClassificationRule(
            id=(rule_id := uuid.uuid4()), organization_id=ws.org_id, created_by=ws.user_id, match_type="vendor",
            match_pattern="Sam Rivera", category="rental_revenue", source="user_correction", is_active=True,
            times_applied=0,
        ))
        await db.flush()
        db.add_all([
            ClassificationRuleSplitProperty(rule_id=rule_id, property_id=house, position=position)
            for position, house in enumerate((ws.old_house, ws.new_house))
        ])
    async with ws.sessions() as db, db.begin():
        rule = (await db.execute(select(ClassificationRule).where(ClassificationRule.id == rule_id))).scalar_one()
        txn = await _txn(db, seeded)
        with patch.object(rule_actions, "refresh_open_receipt", wraps=refresh_open_receipt) as refresh:
            assert await rule_actions.file_by_rule(db, txn, rule)

    refresh.assert_awaited_once()
    assert (await _receipt(seeded)).signed_lease_id in {seeded.earlier_lease, seeded.later_lease}


async def _reassign(seeded: Seeded) -> list[uuid.UUID]:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        counts = await db_admin_repo.bulk_update_property(
            db, str(ws.org_id), "rivera", "centerpoint-aug", str(ws.new_house),
        )
    return counts.updated_ids


@pytest.mark.asyncio
async def test_the_admin_reassign_hands_the_refresh_only_rows_with_a_pending_receipt(seeded: Seeded) -> None:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        await db.execute(update(Transaction).where(Transaction.id == seeded.transaction_id).values(
            vendor="Sam Rivera", extraction_id=ws.extraction_id,
        ))
    assert await _reassign(seeded) == [seeded.transaction_id]


@pytest.mark.asyncio
async def test_the_admin_reassign_skips_rows_with_no_pending_receipt(seeded: Seeded) -> None:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        await db.execute(update(Transaction).where(Transaction.id == seeded.transaction_id).values(
            vendor="Sam Rivera", extraction_id=ws.extraction_id, applicant_id=None,
        ))
    assert await _reassign(seeded) == []


@pytest.mark.asyncio
async def test_a_reassign_of_more_rows_than_one_chunk_locks_in_chunks_and_refreshes_the_last(seeded: Seeded) -> None:
    """Over a thousand ids are locked in chunks, so a bulk reassign stays under the driver's bind limit."""
    ws = seeded.ws
    ids = [*(uuid.uuid4() for _ in range(receipt_refresh._REFRESH_CHUNK + 5)), seeded.transaction_id]
    async with ws.sessions() as db, db.begin():
        await db.execute(update(Transaction).where(Transaction.id == seeded.transaction_id).values(property_id=ws.new_house))
        with patch.object(receipt_refresh.transaction_repo, "lock_live_transactions", wraps=receipt_refresh.transaction_repo.lock_live_transactions) as lock:
            await receipt_refresh.refresh_open_receipts_of(db, transaction_ids=ids, organization_id=ws.org_id)

    assert [len(call.args[1]) for call in lock.call_args_list] == [receipt_refresh._REFRESH_CHUNK, 6]
    assert (await _receipt(seeded)).signed_lease_id == seeded.later_lease
