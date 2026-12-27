"""The pending list and the send agree on whether a receipt has a lease, on the real database.

The list's ``has_lease`` flag (SQL) and the send's lease choice (``leases_at_house``) answer one
question: is there a lease at the house the payment is filed under, or else one that names no house.
A tenant leased only at another house is blocked (``no_lease``) in both, and a lease naming no house
stands in only when no lease names the payment's house. Needs Postgres: ``MBK_TEST_POSTGRES_URL`` set
to an asyncpg URL of a database migrated with ``alembic upgrade head``. Skipped otherwise.
"""
import datetime as dt
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import select, update

from app.models.leases.signed_lease import SignedLease
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.services.leases.receipt_address_resolver import resolve_property_address
from app.services.leases.receipt_period_resolver import resolve_lease_and_period
from app.services.leases.receipt_refresh import refresh_open_receipt
from tests.receipt_postgres_support import Seeded, open_seeded, receipt_of as _receipt
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def seeded() -> AsyncIterator[Seeded]:
    async with open_seeded(POSTGRES_URL or "") as seeded_payment:
        yield seeded_payment


async def _third_house(seeded: Seeded) -> uuid.UUID:
    ws = seeded.ws
    third = uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(Property(id=third, organization_id=ws.org_id, user_id=ws.user_id, name="1 Third St"))
    return third


async def _set_leases(seeded: Seeded, *, drop_later: bool = False, earlier_house: uuid.UUID | None | str = "keep",
                      later_house: uuid.UUID | None | str = "keep") -> None:
    async with seeded.ws.sessions() as db, db.begin():
        if drop_later:
            await db.execute(update(SignedLease).where(SignedLease.id == seeded.later_lease).values(
                deleted_at=dt.datetime.now(dt.timezone.utc)))
        for lease_id, house in ((seeded.earlier_lease, earlier_house), (seeded.later_lease, later_house)):
            if house != "keep":
                await db.execute(update(SignedLease).where(SignedLease.id == lease_id).values(property_id=house))


async def _file_under(seeded: Seeded, house: uuid.UUID) -> None:
    ws = seeded.ws
    async with ws.sessions() as db, db.begin():
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        txn.property_id = house
        await db.flush()
        await refresh_open_receipt(db, txn=txn, organization_id=ws.org_id)


async def _list_and_send_sides(seeded: Seeded) -> tuple[bool, uuid.UUID | None, uuid.UUID | None]:
    ws = seeded.ws
    async with ws.sessions() as db:
        rows = await pending_rent_receipt_repo.list_open(db, ws.org_id, ws.user_id)
        txn = (await db.execute(select(Transaction).where(Transaction.id == seeded.transaction_id))).scalar_one()
        _, address_lease = await resolve_property_address(
            db, applicant_id=txn.applicant_id, organization_id=ws.org_id, user_id=ws.user_id,
            on=txn.transaction_date, property_id=txn.property_id,
        )
        period_lease, _, _ = await resolve_lease_and_period(
            db, user_id=ws.user_id, organization_id=ws.org_id, applicant_id=txn.applicant_id,
            txn_date=txn.transaction_date, property_id=txn.property_id,
        )
    assert address_lease == period_lease
    return rows[0].has_lease, address_lease, (await _receipt(seeded)).signed_lease_id


@pytest.mark.asyncio
async def test_a_tenant_leased_only_at_another_house_is_blocked_in_the_list_and_the_send(seeded: Seeded) -> None:
    await _set_leases(seeded, drop_later=True)
    await _file_under(seeded, seeded.ws.new_house)

    has_lease, send_lease, receipt_lease = await _list_and_send_sides(seeded)

    assert (has_lease, send_lease, receipt_lease) == (False, None, None)


@pytest.mark.asyncio
async def test_a_lease_at_the_payments_house_is_usable_in_both(seeded: Seeded) -> None:
    await _file_under(seeded, seeded.ws.new_house)

    assert await _list_and_send_sides(seeded) == (True, seeded.later_lease, seeded.later_lease)


@pytest.mark.asyncio
async def test_a_lease_naming_no_house_keeps_the_receipt_when_the_payment_is_placed_at_a_house(seeded: Seeded) -> None:
    await _set_leases(seeded, drop_later=True, earlier_house=None)
    await _file_under(seeded, seeded.ws.new_house)

    assert await _list_and_send_sides(seeded) == (True, seeded.earlier_lease, seeded.earlier_lease)


@pytest.mark.asyncio
async def test_a_house_less_lease_stands_in_beside_another_houses_lease(seeded: Seeded) -> None:
    """The earlier lease names the old house, the later names none: a third house falls to the one naming none."""
    await _set_leases(seeded, later_house=None)
    third = await _third_house(seeded)
    await _file_under(seeded, third)

    assert await _list_and_send_sides(seeded) == (True, seeded.later_lease, seeded.later_lease)


@pytest.mark.asyncio
async def test_a_lease_naming_the_house_wins_over_one_naming_none(seeded: Seeded) -> None:
    await _set_leases(seeded, later_house=None)
    await _file_under(seeded, seeded.ws.old_house)

    assert await _list_and_send_sides(seeded) == (True, seeded.earlier_lease, seeded.earlier_lease)
