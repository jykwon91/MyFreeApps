"""A property with transactions can't be deleted: its rent and costs would drop off Schedule E."""
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from decimal import Decimal
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.core.permissions import require_write_access
from app.core.property_delete_constants import (
    PROPERTY_HAS_TAX_RECORDS_CODE,
    PROPERTY_HAS_TAX_RECORDS_MESSAGE,
)
from app.main import app
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrgRole
from app.models.properties.property import Property, PropertyType
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.services.properties import property_service
from app.services.properties.property_has_tax_records_error import PropertyHasTaxRecordsError


@pytest.fixture(autouse=True)
def _service_uses_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        yield db
        await db.commit()

    with patch.object(property_service, "unit_of_work", _unit_of_work):
        yield


def _ctx(org: Organization, user: User) -> RequestContext:
    return RequestContext(organization_id=org.id, user_id=user.id, org_role=OrgRole.OWNER)


async def _house(db: AsyncSession, org: Organization, user: User, name: str = "Elm House") -> Property:
    house = Property(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, name=name, type=PropertyType.LONG_TERM,
    )
    db.add(house)
    await db.commit()
    return house


def _rent(org: Organization, user: User, **values: object) -> Transaction:
    fields: dict[str, object] = dict(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, transaction_date=date(2025, 6, 15),
        tax_year=2025, amount=Decimal("1000.00"), transaction_type="income", category="rental_revenue",
        status="approved", tax_relevant=True, schedule_e_line="line_3_rents_received",
    )
    fields.update(values)
    return Transaction(**fields)


async def _exists(db: AsyncSession, property_id: uuid.UUID) -> bool:
    return (await db.execute(select(Property.id).where(Property.id == property_id))).first() is not None


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["approved", "pending", "needs_review", "unverified", "duplicate"])
async def test_a_property_with_a_transaction_is_kept(
    db: AsyncSession, test_user: User, test_org: Organization, status: str,
) -> None:
    house = await _house(db, test_org, test_user)
    txn = _rent(test_org, test_user, property_id=house.id, status=status)
    db.add(txn)
    await db.commit()

    with pytest.raises(PropertyHasTaxRecordsError) as refused:
        await property_service.delete_property(_ctx(test_org, test_user), house.id)

    assert refused.value.transaction_count == 1
    assert await _exists(db, house.id)
    await db.refresh(txn)
    assert txn.property_id == house.id


@pytest.mark.asyncio
async def test_a_share_of_a_split_counts_as_a_transaction(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    other = await _house(db, test_org, test_user, "Oak House")
    split = _rent(test_org, test_user)
    split.property_splits = [
        TransactionPropertySplit(property_id=house.id, amount=Decimal("400.00")),
        TransactionPropertySplit(property_id=other.id, amount=Decimal("600.00")),
    ]
    db.add(split)
    await db.commit()

    with pytest.raises(PropertyHasTaxRecordsError) as refused:
        await property_service.delete_property(_ctx(test_org, test_user), house.id)

    assert refused.value.transaction_count == 1
    assert await _exists(db, house.id)


@pytest.mark.asyncio
async def test_a_property_with_no_transactions_is_deleted(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    other = await _house(db, test_org, test_user, "Oak House")
    db.add(_rent(test_org, test_user, property_id=other.id))
    await db.commit()

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True
    assert not await _exists(db, house.id)


@pytest.mark.asyncio
async def test_deleted_transactions_dont_keep_a_property(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    db.add(_rent(
        test_org, test_user, property_id=house.id, status="duplicate", deleted_at=datetime.now(timezone.utc),
    ))
    await db.commit()

    assert await property_service.delete_property(_ctx(test_org, test_user), house.id) is True


@pytest.mark.asyncio
async def test_another_organizations_property_is_not_found(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    house = await _house(db, test_org, test_user)
    stranger = RequestContext(organization_id=uuid.uuid4(), user_id=test_user.id, org_role=OrgRole.OWNER)

    assert await property_service.delete_property(stranger, house.id) is False
    assert await _exists(db, house.id)


def test_the_route_answers_409_with_a_code_and_the_reason() -> None:
    ctx = RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role=OrgRole.OWNER)
    app.dependency_overrides[require_write_access] = lambda: ctx
    try:
        with patch(
            "app.api.properties.property_service.delete_property",
            side_effect=PropertyHasTaxRecordsError(3),
        ):
            response = TestClient(app).delete(f"/properties/{uuid.uuid4()}")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 409
    assert response.json()["detail"] == {
        "code": PROPERTY_HAS_TAX_RECORDS_CODE,
        "message": PROPERTY_HAS_TAX_RECORDS_MESSAGE,
        "transaction_count": 3,
        "recompute_clears": False,
    }
