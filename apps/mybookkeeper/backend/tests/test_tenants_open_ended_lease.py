"""A latest running lease with no ``ends_on`` keeps the tenancy open (month-to-month).

``list_tenants`` / ``count_tenants`` used ``max(ends_on)``, which ignores NULL, so
a tenant who moved from a fixed term to month-to-month read as ended. Every
reader of "has the contract ended" must agree: the SQL list, the count, the
Python ``is_ended`` and the ``contract_end`` the Tenants page shows. "Latest" is
by ``starts_on`` (then creation), not by creation: leases are imported after the
fact and renewals are entered ahead of time. Only a signed or active lease can
be open-ended; ending one stamps ``ended_at`` and leaves ``ends_on`` empty. The
SQL runs on SQLite and, when ``MBK_TEST_POSTGRES_URL`` is set, on Postgres too.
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
    session: AsyncSession, owner: tuple[uuid.UUID, uuid.UUID], *leases: tuple[D | None, D | None, int] | tuple[D | None, D | None, int, str],
) -> Applicant:
    """A tenant with leases given as (starts_on, ends_on, created day offset[, status])."""
    org_id, user_id = owner
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org_id, user_id=user_id, stage="lease_signed", legal_name="Sam Rivera",
    )
    session.add(applicant)
    await session.flush()
    for starts_on, ends_on, created_offset, *status in leases:
        session.add(SignedLease(
            user_id=user_id, organization_id=org_id, applicant_id=applicant.id,
            kind="imported", status=status[0] if status else "active", starts_on=starts_on, ends_on=ends_on,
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


async def test_month_to_month_then_fixed_follows_the_later_fixed_term(session, owner) -> None:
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


async def test_a_back_entered_old_fixed_lease_does_not_end_a_month_to_month_tenant(session, owner) -> None:
    """The old lease is created last but started first, so it is not the latest."""
    tenant = await _tenant(session, owner, (D(2025, 1, 1), None, 0), (D(2023, 1, 1), D(2024, 1, 1), 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([tenant.id], 1)
    assert reloaded.contract_end is None
    assert not applicant_repo.is_ended(reloaded, TODAY)


async def test_a_later_starting_month_to_month_entered_first_keeps_the_tenancy_open(session, owner) -> None:
    """The month-to-month renewal starts later but was created first."""
    tenant = await _tenant(session, owner, (D(2027, 1, 1), None, 0), (D(2025, 1, 1), D(2025, 12, 31), 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([tenant.id], 1)
    assert reloaded.contract_end is None


async def test_a_fixed_lease_entered_first_but_starting_later_supersedes_month_to_month(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2025, 6, 1), D(2026, 1, 1), 0), (D(2024, 1, 1), None, 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2026, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_same_start_ties_go_to_the_lease_created_last(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2025, 1, 1), D(2025, 6, 1), 0), (D(2025, 1, 1), None, 10))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([tenant.id], 1)
    assert reloaded.contract_end is None
    assert not applicant_repo.is_ended(reloaded, TODAY)


async def test_an_abandoned_draft_renewal_that_started_later_does_not_end_an_active_month_to_month(
    session, owner,
) -> None:
    """The draft is the latest by start and has an expired ``ends_on``; it must not count."""
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), None, 0), (D(2025, 6, 1), D(2025, 9, 1), 10, "draft"),
    )

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([tenant.id], 1)
    assert reloaded.contract_end is None
    assert not applicant_repo.is_ended(reloaded, TODAY)


async def test_a_running_lease_with_no_start_date_ranks_oldest(session, owner) -> None:
    """Rule: a lease with no ``starts_on`` is the oldest, so a dated lease is the latest.

    Here the dated lease is ended and expired, so the tenant reads as ended, as
    before this change; a start date on the month-to-month lease is what opens it.
    """
    tenant = await _tenant(session, owner, (None, None, 0), (D(2023, 1, 1), D(2024, 1, 1), 10, "ended"))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2024, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_an_expired_fixed_lease_then_a_terminated_month_to_month_reads_as_ended(session, owner) -> None:
    """Terminating a lease leaves ``ends_on`` empty, so the NULL means "not captured"."""
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), None, 10, "terminated"),
    )

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2025, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_an_ended_month_to_month_lease_reads_as_ended(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), None, 10, "ended"))

    listed, _ = await _listed_and_counted(session, owner)

    assert listed == []
    assert applicant_repo.is_ended(await _with_leases_loaded(session, tenant), TODAY)


@pytest.mark.parametrize("status", ["draft", "generated", "sent"])
async def test_an_unsigned_renewal_does_not_make_a_tenant_open_ended(session, owner, status: str) -> None:
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), None, 10, status),
    )

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_a_signed_month_to_month_lease_is_open_ended(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), None, 10, "signed"))

    listed, _ = await _listed_and_counted(session, owner)

    assert listed == [tenant.id]
