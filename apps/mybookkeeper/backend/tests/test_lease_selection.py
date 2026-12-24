"""Which lease holds a date: status, early endings and the tenant tie-break. Dates are fixed."""
import datetime as _dt
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.services.leases.lease_selection import effective_end, lease_holding_date, lease_term_holds
from app.services.transactions.tenancy_window import tenants_with_lease_covering

D = _dt.date
_CREATED = _dt.datetime(2025, 1, 1, tzinfo=_dt.timezone.utc)


def _lease(
    status: str, starts_on: D | None, ends_on: D | None, ended_on: D | None = None,
) -> SignedLease:
    return SignedLease(
        id=uuid.uuid4(), user_id=uuid.uuid4(), organization_id=uuid.uuid4(), kind="imported",
        status=status, starts_on=starts_on, ends_on=ends_on, created_at=_CREATED,
        ended_at=_dt.datetime(ended_on.year, ended_on.month, ended_on.day, 15, tzinfo=_dt.timezone.utc)
        if ended_on else None,
    )


@pytest.mark.parametrize("status", ["draft", "generated", "sent"])
def test_a_tenant_whose_only_lease_is_unsigned_holds_no_date(status: str) -> None:
    assert lease_holding_date([_lease(status, D(2025, 1, 1), D(2025, 12, 31))], D(2025, 6, 1)) is None


def test_a_signed_lease_holds_its_date() -> None:
    lease = _lease("signed", D(2025, 1, 1), D(2025, 12, 31))
    assert lease_holding_date([lease], D(2025, 6, 1)) is lease


def test_a_lease_that_expired_and_was_marked_ended_later_keeps_its_end_date() -> None:
    """Marking a lease ended stamps ``ended_at`` when the host acted, long after ``ends_on``."""
    lease = _lease("ended", D(2024, 1, 1), D(2025, 3, 1), ended_on=D(2025, 6, 1))

    assert effective_end(lease) == D(2025, 3, 1)
    assert lease_term_holds(lease, D(2025, 2, 1))
    assert not lease_term_holds(lease, D(2025, 4, 1))


def test_a_lease_ended_early_stops_at_the_day_it_was_ended() -> None:
    lease = _lease("terminated", D(2024, 1, 1), D(2026, 12, 31), ended_on=D(2025, 3, 1))

    assert effective_end(lease) == D(2025, 3, 1)
    assert not lease_term_holds(lease, D(2025, 6, 1))


def test_an_ended_lease_with_no_end_date_stops_when_it_was_ended() -> None:
    assert effective_end(_lease("ended", D(2024, 1, 1), None, ended_on=D(2025, 3, 1))) == D(2025, 3, 1)


def test_ended_at_on_a_running_lease_is_ignored() -> None:
    assert effective_end(_lease("active", D(2024, 1, 1), D(2026, 12, 31), ended_on=D(2025, 3, 1))) == D(2026, 12, 31)


async def _tenant(db: AsyncSession, lease: SignedLease) -> Applicant:
    org, user = uuid.uuid4(), uuid.uuid4()
    applicant = Applicant(
        id=uuid.uuid4(), organization_id=org, user_id=user, stage="lease_signed", legal_name="Sam Rivera",
    )
    db.add(applicant)
    await db.flush()
    lease.applicant_id, lease.organization_id, lease.user_id = applicant.id, org, user
    db.add(lease)
    await db.flush()
    await db.refresh(applicant, ["signed_leases"])
    return applicant


async def test_the_same_name_tie_break_ignores_a_lease_that_was_ended_months_ago(db: AsyncSession) -> None:
    """Both same-named tenants have a lease with a far-off ``ends_on``; one was ended in March."""
    left = await _tenant(db, _lease("terminated", D(2024, 1, 1), D(2026, 12, 31), ended_on=D(2025, 3, 1)))
    stayed = await _tenant(db, _lease("active", D(2024, 1, 1), D(2026, 12, 31)))

    assert tenants_with_lease_covering([left, stayed], D(2025, 12, 1)) == [stayed]
