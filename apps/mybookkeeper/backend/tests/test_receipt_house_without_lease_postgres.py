"""A payment moved to a house the tenant has no lease at leaves its unsent receipt with no lease, on the real database.

The receipt used to fall back to the tenant's lease at another house, so a payment re-filed under a
third house could send a receipt naming that house's period and the wrong lease. With no lease at the
house the receipt now has none, which the send refuses (``no_lease``) until the host fixes the house or
adds the lease. Needs Postgres: ``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated
with ``alembic upgrade head``. Skipped otherwise.
"""
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.services.leases.receipt_address_resolver import resolve_property_address
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import Seeded, claim as _claim, open_seeded, receipt_of as _receipt
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


async def _move_to_a_house_with_no_lease(seeded: Seeded) -> uuid.UUID:
    ws = seeded.ws
    third = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(Property(id=third, organization_id=ws.org_id, user_id=ws.user_id, name="1 Third St"))
        await db.flush()
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.property_id = third
        await db.flush()
        await refresh_open_receipt(db, txn=txn, user_id=ws.user_id, organization_id=ws.org_id)
    return third


@pytest.mark.asyncio
async def test_an_unsent_receipt_moved_to_a_house_with_no_lease_keeps_no_lease(seeded: Seeded) -> None:
    await _move_to_a_house_with_no_lease(seeded)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.signed_lease_id) == ("pending", None)


@pytest.mark.asyncio
async def test_the_send_side_finds_no_lease_for_that_house(seeded: Seeded) -> None:
    ws = seeded.ws
    third = await _move_to_a_house_with_no_lease(seeded)

    async with ws.sessions() as db:
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        _, lease_id = await resolve_property_address(
            db, applicant_id=txn.applicant_id, organization_id=ws.org_id, user_id=ws.user_id,
            on=txn.transaction_date, property_id=third,
        )

    assert lease_id is None


@pytest.mark.asyncio
async def test_a_receipt_a_send_already_claimed_is_left_on_its_lease(seeded: Seeded) -> None:
    assert await _claim(seeded) is not None

    await _move_to_a_house_with_no_lease(seeded)

    receipt = await _receipt(seeded)
    assert (receipt.status, receipt.signed_lease_id) == ("sending", seeded.earlier_lease)
