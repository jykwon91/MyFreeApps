"""A newest lease with no ``ends_on`` keeps the tenancy open (month-to-month).

``list_tenants`` / ``count_tenants`` used ``max(ends_on)``, which ignores NULL, so
a tenant who moved from a fixed term to month-to-month read as ended. Every
reader of "has the contract ended" must agree: the SQL list, the count, the
Python ``is_ended`` and the ``contract_end`` the Tenants page shows. The SQL runs
on SQLite and, when ``MBK_TEST_POSTGRES_URL`` is set, on Postgres too.
"""
import datetime as _dt
import os
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User
from app.repositories.applicants import applicant_repo

POSTGRES_URL = os.environ.get("MBK_TEST_POSTGRES_URL")
D = _dt.date
TODAY = D(2026, 6, 15)
_CREATED = _dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc)


@pytest_asyncio.fixture(params=["sqlite", "postgres"])
async def session(request: pytest.FixtureRequest, db: AsyncSession) -> AsyncIterator[AsyncSession]:
    if request.param == "sqlite":
        yield db
        return
    if not POSTGRES_URL:
        pytest.skip("MBK_TEST_POSTGRES_URL isn't set")
    engine = create_async_engine(POSTGRES_URL)
    try:
        async with engine.connect() as connection:
            outer = await connection.begin()
            pg = AsyncSession(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
            try:
                yield pg
            finally:
                await pg.close()
                await outer.rollback()
    finally:
        await engine.dispose()


@pytest_asyncio.fixture()
async def owner(session: AsyncSession) -> tuple[uuid.UUID, uuid.UUID]:
    user = User(
        id=uuid.uuid4(), email=f"o-{uuid.uuid4().hex[:8]}@example.com", hashed_password="h",
        is_active=True, is_superuser=False, is_verified=True,
    )
    org = Organization(id=uuid.uuid4(), name="Org", created_by=user.id)
    session.add_all([user, org])
    await session.flush()
    session.add(OrganizationMember(organization_id=org.id, user_id=user.id, org_role="owner"))
    await session.flush()
    return org.id, user.id


async def _tenant(
    session: AsyncSession, owner: tuple[uuid.UUID, uuid.UUID], *leases: tuple[D, D | None, int],
) -> Applicant:
    """A tenant with leases given as (starts_on, ends_on, created day offset)."""
    org_id, user_id = owner
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id, stage="lease_signed", legal_name="Sam Rivera",
    )
    session.add(applicant)
    await session.flush()
    for starts_on, ends_on, created_offset in leases:
        session.add(SignedLease(
            user_id=user_id, organization_id=org_id, applicant_id=applicant.id,
            kind="imported", status="active", starts_on=starts_on, ends_on=ends_on,
            created_at=_CREATED + _dt.timedelta(days=created_offset),
        ))
    await session.flush()
    return applicant


async def _listed_and_counted(
    session: AsyncSession, owner: tuple[uuid.UUID, uuid.UUID],
) -> tuple[list[uuid.UUID], int]:
    org_id, user_id = owner
    rows = await applicant_repo.list_tenants(session, organization_id=org_id, user_id=user_id, today=TODAY)
    count = await applicant_repo.count_tenants(session, organization_id=org_id, user_id=user_id, today=TODAY)
    return [row.id for row in rows], count


async def _with_leases_loaded(session: AsyncSession, tenant: Applicant) -> Applicant:
    await session.refresh(tenant, ["signed_leases"])
    return tenant


async def test_fixed_then_month_to_month_is_still_a_tenant(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), None, 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([tenant.id], 1)
    assert reloaded.contract_end is None
    assert not applicant_repo.is_ended(reloaded, TODAY)


async def test_month_to_month_then_fixed_follows_the_newest_fixed_term(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0), (D(2025, 1, 1), D(2026, 1, 1), 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2026, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_only_fixed_leases_still_end_by_the_latest_end_date(session, owner) -> None:
    expired = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), D(2026, 1, 1), 10))
    current = await _tenant(session, owner, (D(2025, 1, 1), D(2027, 1, 1), 0))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([current.id], 1)
    assert applicant_repo.is_ended(await _with_leases_loaded(session, expired), TODAY)


async def test_a_tenant_with_no_lease_is_listed(session, owner) -> None:
    tenant = await _tenant(session, owner)

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)
    assert not applicant_repo.is_ended(await _with_leases_loaded(session, tenant), TODAY)
