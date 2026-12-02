"""A split change can be serialized once its unit of work has closed.

The route builds ``TransactionRead`` after ``set_split`` / ``remove_split``
return, when the session is gone, so everything the response reads must have
been loaded inside it. The other split tests swap in a session that never
closes, which hides a lazy load; this one hands the service a session that
really commits and closes.
"""
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.context import worker_context
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.user.user import User
from app.schemas.transactions.transaction import TransactionRead
from app.schemas.transactions.transaction_property_split_request import TransactionPropertySplitRequest
from app.services.transactions import property_split_service
from tests import test_transaction_routes as routes
from tests.test_transaction_routes import _seed_transaction

org = routes.org
owner = routes.owner


@pytest.fixture()
def closing_unit_of_work(db: AsyncSession):
    maker = async_sessionmaker(db.bind, expire_on_commit=False)

    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with maker() as session, session.begin():
            yield session

    with patch("app.services.transactions.property_split_service.unit_of_work", _unit_of_work):
        yield


async def _two_houses(db: AsyncSession, org: Organization, owner: User) -> list[Property]:
    houses = [
        Property(id=uuid.uuid4(), organization_id=org.id, user_id=owner.id, name=name, address=name)
        for name in ("6732 Peerless", "6734 Peerless")
    ]
    db.add_all(houses)
    await db.commit()
    return houses


@pytest.mark.asyncio
async def test_a_split_can_be_serialized_after_the_session_closes(
    db: AsyncSession, org: Organization, owner: User, closing_unit_of_work,
) -> None:
    houses = await _two_houses(db, org, owner)
    txn = await _seed_transaction(db, org, owner, property_id=houses[0].id, amount=Decimal("100.00"))

    split = await property_split_service.set_split(
        worker_context(org.id, owner.id), txn.id,
        TransactionPropertySplitRequest(even_across=[house.id for house in houses]),
    )

    assert split is not None
    body = TransactionRead.model_validate(split)
    assert sorted(share.amount for share in body.property_splits) == [Decimal("50.00"), Decimal("50.00")]
    assert body.property_id is None


@pytest.mark.asyncio
async def test_a_removed_split_can_be_serialized_after_the_session_closes(
    db: AsyncSession, org: Organization, owner: User, closing_unit_of_work,
) -> None:
    houses = await _two_houses(db, org, owner)
    txn = await _seed_transaction(db, org, owner, property_id=houses[0].id, amount=Decimal("100.00"))
    ctx = worker_context(org.id, owner.id)
    await property_split_service.set_split(
        ctx, txn.id, TransactionPropertySplitRequest(even_across=[house.id for house in houses]),
    )

    removed = await property_split_service.remove_split(ctx, txn.id)

    assert removed is not None
    body = TransactionRead.model_validate(removed)
    assert body.property_splits == []
    assert body.property_id is None


@pytest.mark.asyncio
async def test_a_missing_transaction_is_none_not_an_error(
    db: AsyncSession, org: Organization, owner: User, closing_unit_of_work,
) -> None:
    ctx = worker_context(org.id, owner.id)
    request = TransactionPropertySplitRequest(even_across=[uuid.uuid4(), uuid.uuid4()])

    assert await property_split_service.set_split(ctx, uuid.uuid4(), request) is None
    assert await property_split_service.remove_split(ctx, uuid.uuid4()) is None
