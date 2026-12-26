"""An unsent receipt follows its payment to another tenant, on the real database.

Re-attributing a payment to a different tenant re-resolves the unsent receipt's lease
and period (``refresh_open_receipt``) and must also move the receipt's own ``applicant_id``,
in the same pending-only write, so a send that claimed the receipt first keeps the tenant
it is sending to. Needs Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a
database migrated with ``alembic upgrade head``. Skipped otherwise.
"""
import datetime as dt
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases import receipt_service
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import (
    PAID, Seeded, add_second_tenant, claim as _claim, open_seeded, receipt_of as _receipt,
)
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


async def _reattribute(seeded: Seeded, applicant_id) -> None:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.applicant_id = applicant_id
        await db.flush()
        await refresh_open_receipt(db, txn=txn, user_id=ws.user_id, organization_id=ws.org_id)


@pytest.mark.asyncio
async def test_an_unsent_receipt_moves_to_the_new_tenant_and_their_lease(seeded: Seeded) -> None:
    other = await add_second_tenant(seeded)

    await _reattribute(seeded, other.applicant_id)

    receipt = await _receipt(seeded)
    assert (receipt.applicant_id, receipt.signed_lease_id) == (other.applicant_id, other.lease_id)


@pytest.mark.asyncio
async def test_a_receipt_a_send_claimed_keeps_its_tenant(seeded: Seeded) -> None:
    other = await add_second_tenant(seeded)
    original = (await _receipt(seeded)).applicant_id
    assert await _claim(seeded) is not None

    await _reattribute(seeded, other.applicant_id)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.applicant_id, receipt.signed_lease_id) == ("sending", original, seeded.earlier_lease)


@pytest.mark.asyncio
async def test_the_conditional_write_names_the_tenant_and_skips_a_claimed_row(seeded: Seeded) -> None:
    ws = seeded.ws
    other = await add_second_tenant(seeded)
    receipt = await _receipt(seeded)
    assert await _claim(seeded) is not None

    async with ws.sessions() as db, db.begin():
        written = await pending_rent_receipt_repo.set_applicant_lease_and_period_if_pending(
            db, receipt_id=receipt.id, organization_id=ws.org_id, applicant_id=other.applicant_id,
            signed_lease_id=other.lease_id, period_start_date=PAID, period_end_date=dt.date(2026, 7, 31),
        )

    assert not written
    assert (await _receipt(seeded)).applicant_id == receipt.applicant_id


@pytest.mark.asyncio
@pytest.mark.parametrize("claim_first", [False, True], ids=["pending", "claimed"])
async def test_attributing_again_moves_only_a_receipt_still_pending(seeded: Seeded, claim_first: bool) -> None:
    ws = seeded.ws
    other = await add_second_tenant(seeded)
    original = (await _receipt(seeded)).applicant_id
    if claim_first:
        assert await _claim(seeded) is not None

    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.applicant_id = other.applicant_id
        await db.flush()
        await receipt_service.create_pending_receipt_in_session(
            db, transaction_id=txn.id, applicant_id=other.applicant_id, user_id=ws.user_id, organization_id=ws.org_id,
        )

    receipt = await _receipt(seeded)
    expected = (original, seeded.earlier_lease) if claim_first else (other.applicant_id, other.lease_id)
    assert (receipt.applicant_id, receipt.signed_lease_id) == expected
