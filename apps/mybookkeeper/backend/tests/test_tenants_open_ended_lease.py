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
import time
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.core.lease_term_end import effective_end
from app.core.tenancy_window_constants import POST_END_GRACE_DAYS
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User
from app.repositories.applicants import applicant_repo
from app.services.transactions.tenancy_window import is_lapsed_on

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


async def _end_lease_on(session: AsyncSession, tenant: Applicant, status: str, day: D) -> None:
    """Stamp ``ended_at`` on the tenant's lease of this status, as ending or terminating one does."""
    await session.refresh(tenant, ["signed_leases"])
    lease = next(lease for lease in tenant.signed_leases if lease.status == status)
    lease.ended_at = _dt.datetime(day.year, day.month, day.day, 12, tzinfo=_dt.timezone.utc)
    await session.flush()


@pytest.mark.parametrize("status", ["draft", "generated", "sent"])
async def test_an_unsigned_renewal_with_a_future_end_does_not_keep_an_expired_tenant_listed(
    session, owner, status: str,
) -> None:
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), D(2027, 1, 1), 10, status),
    )

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2025, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_a_signed_renewal_with_a_future_end_still_keeps_the_tenant_listed(session, owner) -> None:
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), D(2027, 1, 1), 10, "signed"),
    )

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)
    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2027, 1, 1)


@pytest.mark.parametrize("status", ["terminated", "ended"])
async def test_a_lone_ended_month_to_month_lease_ends_the_tenancy_on_the_day_it_was_ended(
    session, owner, status: str,
) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0, status))
    await _end_lease_on(session, tenant, status, D(2025, 3, 1))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2025, 3, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_a_lone_month_to_month_lease_ended_in_the_future_is_still_in_force(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0, "terminated"))
    await _end_lease_on(session, tenant, "terminated", D(2026, 9, 1))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)


async def test_an_ended_lease_with_no_end_day_at_all_is_not_guessed_ended(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0, "terminated"))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)
    assert (await _with_leases_loaded(session, tenant)).contract_end is None


async def test_a_lease_terminated_early_ends_the_tenancy_when_it_was_terminated(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2027, 1, 1), 0, "terminated"))
    await _end_lease_on(session, tenant, "terminated", D(2025, 6, 1))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([], 0)
    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2025, 6, 1)


async def test_a_lease_marked_ended_after_it_expired_keeps_its_own_end_date(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0, "ended"))
    await _end_lease_on(session, tenant, "ended", D(2026, 1, 1))

    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2025, 1, 1)


async def test_a_terminated_month_to_month_then_a_signed_fixed_lease_follows_the_fixed_lease(session, owner) -> None:
    tenant = await _tenant(
        session, owner, (D(2024, 1, 1), None, 0, "terminated"), (D(2025, 4, 1), D(2027, 1, 1), 10, "active"),
    )
    await _end_lease_on(session, tenant, "terminated", D(2025, 3, 1))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)
    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2027, 1, 1)


async def test_the_roster_a_batch_attribution_loads_knows_which_tenants_have_lapsed(session, owner) -> None:
    """``is_lapsed_on`` reads the leases ``list_tenants`` loads, on either database."""
    lapsed = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0))
    kept = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0), (D(2025, 1, 1), D(2027, 1, 1), 10, "signed"))
    open_ended = await _tenant(session, owner, (D(2024, 1, 1), None, 0))
    org_id, user_id = owner
    roster = await applicant_repo.list_tenants(
        session, organization_id=org_id, user_id=user_id, include_ended=True, limit=50,
    )
    on = D(2025, 1, 1) + _dt.timedelta(days=POST_END_GRACE_DAYS)

    by_id = {row.id: row for row in roster}
    assert {tid: is_lapsed_on(by_id[tid], on + _dt.timedelta(days=1)) for tid in (lapsed.id, kept.id, open_ended.id)} == {
        lapsed.id: True, kept.id: False, open_ended.id: False,
    }
    assert not is_lapsed_on(by_id[lapsed.id], on)


@pytest.mark.parametrize("status", ["draft", "generated", "sent"])
async def test_a_tenant_whose_only_lease_is_unsigned_is_dated_by_it(session, owner, status: str) -> None:
    """A host can move a tenant to lease_signed by hand while the lease stays unsigned: it still ends."""
    tenant = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0, status))

    listed, count = await _listed_and_counted(session, owner)
    reloaded = await _with_leases_loaded(session, tenant)

    assert (listed, count) == ([], 0)
    assert reloaded.contract_end == D(2025, 1, 1)
    assert applicant_repo.is_ended(reloaded, TODAY)


async def test_an_unsigned_lease_with_a_future_end_keeps_a_tenant_with_no_signed_lease_listed(session, owner) -> None:
    tenant = await _tenant(session, owner, (D(2026, 1, 1), D(2027, 1, 1), 0, "sent"))

    listed, count = await _listed_and_counted(session, owner)

    assert (listed, count) == ([tenant.id], 1)
    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2027, 1, 1)


async def test_the_end_day_of_an_ended_lease_is_its_utc_day_under_any_session_time_zone(session, owner) -> None:
    """``ended_at`` 03:00 UTC on 03-01 is still 02-28 in Chicago: the list must read the UTC day, as ``contract_end`` does."""
    if session.bind.dialect.name != "postgresql":
        pytest.skip("the session time zone only exists on Postgres")
    await session.execute(text("SET LOCAL TIME ZONE 'America/Chicago'"))
    tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0, "terminated"))
    await session.refresh(tenant, ["signed_leases"])
    tenant.signed_leases[0].ended_at = _dt.datetime(2025, 3, 1, 3, tzinfo=_dt.timezone.utc)
    await session.flush()
    org_id, user_id = owner

    rows = await applicant_repo.list_tenants(session, organization_id=org_id, user_id=user_id, today=D(2025, 3, 1))

    assert (await _with_leases_loaded(session, tenant)).contract_end == D(2025, 3, 1)
    assert [row.id for row in rows] == [tenant.id]


async def test_one_tenants_signed_lease_does_not_decide_another_tenants_unsigned_one(session, owner) -> None:
    """The "tenant has no executed lease" test is per tenant: a signed lease elsewhere must not hide a draft's end."""
    signed = await _tenant(session, owner, (D(2024, 1, 1), D(2027, 1, 1), 0, "active"))
    draft_only = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0, "draft"))
    future_draft = await _tenant(session, owner, (D(2024, 1, 1), D(2027, 1, 1), 0, "draft"))
    renewed_draft = await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0, "active"), (D(2025, 1, 1), D(2027, 1, 1), 1, "draft"))

    listed, count = await _listed_and_counted(session, owner)

    assert sorted(listed) == sorted([signed.id, future_draft.id])
    assert count == 2
    assert draft_only.id not in listed and renewed_draft.id not in listed


async def test_another_organizations_signed_lease_never_changes_this_lists_tenants(session, owner) -> None:
    other_user = User(
        id=uuid.uuid4(), email=f"x-{uuid.uuid4().hex[:8]}@example.com", hashed_password="h",
        is_active=True, is_superuser=False, is_verified=True,
    )
    other_org = Organization(id=uuid.uuid4(), name="Other", created_by=other_user.id)
    session.add_all([other_user, other_org])
    await session.flush()
    session.add(OrganizationMember(organization_id=other_org.id, user_id=other_user.id, org_role="owner"))
    await session.flush()
    await _tenant(session, owner, (D(2024, 1, 1), D(2025, 1, 1), 0, "draft"))
    before = await _listed_and_counted(session, owner)

    await _tenant(session, (other_org.id, other_user.id), (D(2024, 1, 1), D(2027, 1, 1), 0, "active"))

    assert await _listed_and_counted(session, owner) == before == ([], 0)


async def test_a_naive_stored_ended_at_is_read_as_utc_whatever_the_machine_time_zone(session, owner, monkeypatch) -> None:
    """SQLite returns naive timestamps; they are UTC, so 20:00 on 03-01 is the 1st even where the machine is behind UTC (local reading gives the 2nd)."""
    monkeypatch.setenv("TZ", "America/Chicago")
    time.tzset()
    try:
        tenant = await _tenant(session, owner, (D(2024, 1, 1), None, 0, "terminated"))
        await session.refresh(tenant, ["signed_leases"])
        tenant.signed_leases[0].ended_at = _dt.datetime(2025, 3, 1, 20)
        assert effective_end(tenant.signed_leases[0]) == D(2025, 3, 1)
    finally:
        monkeypatch.undo()
        time.tzset()
