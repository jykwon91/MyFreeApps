"""A personal row can't take a tenant's rent link or a property from a duplicate.

Absorbing a rental copy onto a personal survivor would otherwise either strip
the tenant link silently (rent falls off the ledger) or hit the CHECK; a
property explicitly picked for a personal survivor is refused, not dropped.
"""
import uuid
from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.core.permissions import current_org_member
from app.main import app
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.transactions import duplicate_service
from app.services.transactions.merge_conflict_error import MergeConflictError
from app.services.transactions.personal_property_error import PersonalPropertyError

TENANT = uuid.uuid4()
PROPERTY = uuid.uuid4()


def _ctx(org: Organization, user: User) -> RequestContext:
    return RequestContext(organization_id=org.id, user_id=user.id, org_role="owner")


def _row(org: Organization, user: User, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": user.id,
        "transaction_date": date(2025, 6, 1), "tax_year": 2025, "vendor": "Zelle",
        "amount": Decimal("80.00"), "transaction_type": "income", "category": "rental_revenue",
        "tags": [], "status": "approved",
    }
    values.update(fields)
    return Transaction(**values)


def _personal(org: Organization, user: User, **fields: object) -> Transaction:
    return _row(org, user, transaction_scope="personal", tax_relevant=False, **fields)


def _patched(db: AsyncSession):
    @asynccontextmanager
    async def _fake():
        yield db

    return (
        patch("app.services.transactions.duplicate_service.AsyncSessionLocal", _fake),
        patch("app.services.transactions.duplicate_service.unit_of_work", _fake),
    )


async def _merge(
    db: AsyncSession, org: Organization, user: User, a: Transaction, b: Transaction,
    survivor: Transaction, overrides: DuplicateMergeOverrides | None = None,
) -> Transaction:
    first, second = _patched(db)
    with first, second:
        return await duplicate_service.merge_transactions(
            _ctx(org, user), a.id, b.id, survivor.id, overrides or DuplicateMergeOverrides(),
        )


async def _keep(
    db: AsyncSession, org: Organization, user: User, keep: Transaction, delete: list[Transaction],
) -> dict[str, int]:
    first, second = _patched(db)
    with first, second:
        return await duplicate_service.keep_transaction(_ctx(org, user), keep.id, [t.id for t in delete])


class TestTenantLinkOntoAPersonalSurvivor:
    @pytest.mark.asyncio
    async def test_keep_refuses_and_leaves_both_rows(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, applicant_id=TENANT, attribution_source="manual")
        db.add_all([survivor, rental])
        await db.commit()

        with pytest.raises(MergeConflictError, match="personal spending"):
            await _keep(db, test_org, test_user, survivor, [rental])

        assert rental.deleted_at is None
        assert survivor.applicant_id is None

    @pytest.mark.asyncio
    async def test_merge_refuses_and_leaves_both_rows(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, applicant_id=TENANT, attribution_source="manual")
        db.add_all([survivor, rental])
        await db.commit()

        with pytest.raises(MergeConflictError, match="personal spending"):
            await _merge(db, test_org, test_user, rental, survivor, survivor)

        assert rental.deleted_at is None
        assert survivor.applicant_id is None

    @pytest.mark.asyncio
    async def test_a_rental_survivor_still_takes_the_tenant_link(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        rental = _row(test_org, test_user, applicant_id=TENANT, attribution_source="manual")
        db.add_all([survivor, rental])
        await db.commit()

        result = await _merge(db, test_org, test_user, rental, survivor, survivor)

        assert result.applicant_id == TENANT

    @pytest.mark.anyio
    async def test_keep_route_answers_409(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, applicant_id=TENANT)
        db.add_all([survivor, rental])
        await db.commit()

        app.dependency_overrides[current_org_member] = lambda: _ctx(test_org, test_user)
        first, second = _patched(db)
        try:
            with first, second:
                async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                    resp = await client.post("/transactions/duplicates/keep", json={
                        "keep_id": str(survivor.id), "delete_ids": [str(rental.id)],
                    })
        finally:
            del app.dependency_overrides[current_org_member]

        assert resp.status_code == 409
        assert "personal spending" in resp.json()["detail"]

    @pytest.mark.anyio
    async def test_merge_route_answers_409(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, applicant_id=TENANT)
        db.add_all([survivor, rental])
        await db.commit()

        app.dependency_overrides[current_org_member] = lambda: _ctx(test_org, test_user)
        first, second = _patched(db)
        try:
            with first, second:
                async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                    resp = await client.post("/transactions/duplicates/merge", json={
                        "transaction_a_id": str(rental.id), "transaction_b_id": str(survivor.id),
                        "surviving_id": str(survivor.id), "field_overrides": {},
                    })
        finally:
            del app.dependency_overrides[current_org_member]

        assert resp.status_code == 409


class TestSpendingCategoryCarryOver:
    @pytest.mark.asyncio
    async def test_personal_survivor_takes_the_spending_category_it_lacks(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        groceries = uuid.uuid4()
        survivor = _personal(test_org, test_user)
        removed = _personal(test_org, test_user, spending_category_id=groceries)
        db.add_all([survivor, removed])
        await db.commit()

        await _keep(db, test_org, test_user, survivor, [removed])

        assert survivor.spending_category_id == groceries

    @pytest.mark.asyncio
    async def test_personal_survivor_keeps_its_own_spending_category(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        own, other = uuid.uuid4(), uuid.uuid4()
        survivor = _personal(test_org, test_user, spending_category_id=own)
        removed = _personal(test_org, test_user, spending_category_id=other)
        db.add_all([survivor, removed])
        await db.commit()

        await _keep(db, test_org, test_user, survivor, [removed])

        assert survivor.spending_category_id == own

    @pytest.mark.asyncio
    async def test_a_rental_survivor_ends_with_no_spending_category(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _row(test_org, test_user)
        removed = _personal(test_org, test_user, spending_category_id=uuid.uuid4())
        db.add_all([survivor, removed])
        await db.commit()

        await _keep(db, test_org, test_user, survivor, [removed])

        assert survivor.spending_category_id is None


class TestMergePropertyOverrideOntoAPersonalSurvivor:
    @pytest.mark.asyncio
    async def test_an_explicit_property_pick_is_refused(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, property_id=PROPERTY)
        db.add_all([survivor, rental])
        await db.commit()

        with pytest.raises(PersonalPropertyError):
            await _merge(
                db, test_org, test_user, rental, survivor, survivor,
                DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.a),
            )

        assert rental.deleted_at is None

    @pytest.mark.anyio
    async def test_the_merge_route_answers_422(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, property_id=PROPERTY)
        db.add_all([survivor, rental])
        await db.commit()

        app.dependency_overrides[current_org_member] = lambda: _ctx(test_org, test_user)
        first, second = _patched(db)
        try:
            with first, second:
                async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
                    resp = await client.post("/transactions/duplicates/merge", json={
                        "transaction_a_id": str(rental.id), "transaction_b_id": str(survivor.id),
                        "surviving_id": str(survivor.id), "field_overrides": {"property_id": "a"},
                    })
        finally:
            del app.dependency_overrides[current_org_member]

        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_picking_the_personal_rows_own_empty_property_is_fine(
        self, db: AsyncSession, test_org: Organization, test_user: User,
    ) -> None:
        survivor = _personal(test_org, test_user)
        rental = _row(test_org, test_user, property_id=PROPERTY)
        db.add_all([survivor, rental])
        await db.commit()

        result = await _merge(
            db, test_org, test_user, rental, survivor, survivor,
            DuplicateMergeOverrides(property_id=DuplicateMergeFieldSource.b),
        )

        assert result.property_id is None
