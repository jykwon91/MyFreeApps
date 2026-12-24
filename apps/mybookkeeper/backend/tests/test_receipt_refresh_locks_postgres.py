"""A receipt refresh and a send's claim take turns on the receipt row, on the real database.

Re-placing a payment re-resolves its unsent receipt's lease and period (``refresh_open_receipt``)
while a send may be claiming the same row. The refresh reads the row ``FOR UPDATE`` so the claim
waits for it and takes the new lease and period, and it writes only while the row is still
``pending``, so a claim that got there first keeps what it is sending. SQLite ignores
``FOR UPDATE`` and has no concurrent writers, so this needs Postgres: ``MBK_TEST_POSTGRES_URL``
set to an asyncpg URL of a database migrated with ``alembic upgrade head``. Skipped otherwise.
"""
import asyncio
from collections.abc import AsyncIterator
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases import receipt_refresh
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import Seeded, claim as _claim, open_seeded, receipt_of as _receipt
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres

# Long enough for a writer queued behind a lock to be seen waiting.
_WAIT = 0.6


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


@pytest.mark.asyncio
async def test_a_claim_waits_for_a_refresh_in_progress_and_takes_the_new_lease(seeded: Seeded) -> None:
    ws = seeded.ws
    paused, resume = asyncio.Event(), asyncio.Event()
    real = receipt_refresh.resolve_lease_and_period

    async def resolve_after_a_pause(*args: object, **kwargs: object):
        paused.set()
        await resume.wait()
        return await real(*args, **kwargs)  # type: ignore[arg-type]

    async def refresh() -> None:
        async with ws.sessions() as db, db.begin():
            txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
            txn.property_id = ws.new_house
            await db.flush()
            await refresh_open_receipt(db, txn=txn, user_id=ws.user_id, organization_id=ws.org_id)

    with patch.object(receipt_refresh, "resolve_lease_and_period", resolve_after_a_pause):
        refreshing = asyncio.create_task(refresh())
        await asyncio.wait_for(paused.wait(), timeout=10)
        claiming = asyncio.create_task(_claim(seeded))
        await asyncio.sleep(_WAIT)
        waited = not claiming.done()
        resume.set()
        await asyncio.wait_for(refreshing, timeout=10)
        claimed = await asyncio.wait_for(claiming, timeout=10)

    assert waited, "the claim went ahead of a refresh that had read the receipt"
    assert claimed is not None
    assert (claimed.status, claimed.signed_lease_id) == ("sending", seeded.later_lease)


@pytest.mark.asyncio
async def test_a_refresh_after_a_committed_claim_writes_nothing(seeded: Seeded) -> None:
    ws = seeded.ws
    assert await _claim(seeded) is not None

    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.property_id = ws.new_house
        await db.flush()
        await refresh_open_receipt(db, txn=txn, user_id=ws.user_id, organization_id=ws.org_id)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.signed_lease_id) == ("sending", seeded.earlier_lease)


@pytest.mark.asyncio
async def test_a_refresh_that_read_the_receipt_before_a_claim_still_writes_nothing(seeded: Seeded) -> None:
    """The write is conditional on the row still being pending, not only on what the refresh read."""
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.property_id = ws.new_house
        stale = await pending_rent_receipt_repo.get_by_transaction_id(db, seeded.transaction_id, ws.org_id)
        assert stale is not None and stale.status == "pending"
        assert await _claim(seeded) is not None  # commits while this session still holds the pending read

        async def return_the_pending_read(*args: object, **kwargs: object) -> PendingRentReceipt:
            return stale

        with patch.object(pending_rent_receipt_repo, "get_by_transaction_id", return_the_pending_read):
            await refresh_open_receipt(db, txn=txn, user_id=ws.user_id, organization_id=ws.org_id)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.signed_lease_id) == ("sending", seeded.earlier_lease)
