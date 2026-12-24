"""A receipt refresh and a send's claim take turns on the receipt row, on the real database.

Re-placing a payment re-resolves its unsent receipt's lease and period (``refresh_open_receipt``)
while a send may be claiming the same row. The refresh reads the row ``FOR UPDATE`` so the claim
waits for it and takes the new lease and period, and it writes only while the row is still
``pending``, so a claim that got there first keeps what it is sending. SQLite ignores
``FOR UPDATE`` and has no concurrent writers, so this needs Postgres: ``MBK_TEST_POSTGRES_URL``
set to an asyncpg URL of a database migrated with ``alembic upgrade head``. Skipped otherwise.
"""
import asyncio
import datetime as dt
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.applicants.applicant import Applicant
from app.models.leases.pending_rent_receipt import PendingRentReceipt
from app.models.leases.signed_lease import SignedLease
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases import receipt_refresh
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.transaction_postgres_support import POSTGRES_URL, Workspace, open_workspace, requires_postgres

pytestmark = requires_postgres

PAID = date(2026, 7, 1)
# Long enough for a writer queued behind a lock to be seen waiting.
_WAIT = 0.6


@dataclass(frozen=True)
class Seeded:
    ws: Workspace
    transaction_id: uuid.UUID
    earlier_lease: uuid.UUID
    later_lease: uuid.UUID


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    """A payment at the old house with a pending receipt on that house's lease; the new house has a later lease."""
    async with open_workspace(POSTGRES_URL or "") as ws:
        applicant_id, txn_id = uuid.uuid4(), uuid.uuid4()
        earlier, later = uuid.uuid4(), uuid.uuid4()
        async with ws.sessions() as db, db.begin():
            db.add(Applicant(
                id=applicant_id, organization_id=ws.org_id, user_id=ws.user_id, stage="lease_signed",
                legal_name="Sam Rivera", contact_email="sam@example.com",
            ))
            await db.flush()
            db.add_all([
                SignedLease(
                    id=lease_id, user_id=ws.user_id, organization_id=ws.org_id, applicant_id=applicant_id,
                    property_id=house, kind="imported", status="active", starts_on=starts, ends_on=ends,
                )
                for lease_id, house, starts, ends in (
                    (earlier, ws.old_house, date(2026, 1, 1), date(2026, 7, 15)),
                    (later, ws.new_house, date(2026, 6, 1), date(2027, 5, 31)),
                )
            ])
            db.add(Transaction(
                id=txn_id, organization_id=ws.org_id, user_id=ws.user_id, transaction_date=PAID, tax_year=2026,
                amount=Decimal("1500.00"), transaction_type="income", category="rental_revenue",
                status="approved", is_manual=False, applicant_id=applicant_id, property_id=ws.old_house,
            ))
            await db.flush()
            await pending_rent_receipt_repo.create_idempotent(
                db, user_id=ws.user_id, organization_id=ws.org_id, transaction_id=txn_id,
                applicant_id=applicant_id, signed_lease_id=earlier,
                period_start_date=date(2026, 7, 1), period_end_date=date(2026, 7, 15),
            )
        yield Seeded(ws, txn_id, earlier, later)


async def _receipt(seeded: Seeded) -> PendingRentReceipt:
    async with seeded.ws.sessions() as db:
        return (await db.execute(
            select(PendingRentReceipt).where(PendingRentReceipt.transaction_id == seeded.transaction_id)
        )).scalar_one()


async def _claim(seeded: Seeded) -> PendingRentReceipt | None:
    async with seeded.ws.sessions() as db, db.begin():
        return await pending_rent_receipt_repo.claim_for_send(
            db, transaction_id=seeded.transaction_id, organization_id=seeded.ws.org_id,
            send_message_id="<m@x>", sender_gmail_address="host@example.com",
            claimed_at=dt.datetime.now(dt.timezone.utc), automatic=False,
        )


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
