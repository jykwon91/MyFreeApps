"""Filling in the start date of a lease that has none (an older import), once and never over a set one."""
from __future__ import annotations

import datetime as _dt
import uuid
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.repositories.leases import signed_lease_repo
from app.services.leases import lease_lifecycle_service
from app.services.leases._lease_helpers import InvalidLeaseStartError

_START = _dt.date(2026, 5, 1)


def _fake_uow_for(session: AsyncSession):
    @asynccontextmanager
    async def _uow():
        yield session
    return _uow


async def _lease(
    db: AsyncSession, user_id: uuid.UUID, org_id: uuid.UUID,
    *, starts_on: _dt.date | None, ends_on: _dt.date | None = None,
    status: str = "signed", ended_at: _dt.datetime | None = None,
) -> uuid.UUID:
    applicant = Applicant(organization_id=org_id, user_id=user_id, stage="lease_signed", legal_name="Tenant")
    db.add(applicant)
    await db.flush()
    lease = SignedLease(
        user_id=user_id, organization_id=org_id, applicant_id=applicant.id, kind="imported", status=status,
        starts_on=starts_on, ends_on=ends_on, ended_at=ended_at,
    )
    db.add(lease)
    await db.flush()
    return lease.id


async def _set_start(db: AsyncSession, user_id: uuid.UUID, org_id: uuid.UUID, lease_id: uuid.UUID, starts_on: _dt.date) -> None:
    with patch.object(lease_lifecycle_service, "unit_of_work", _fake_uow_for(db)):
        await lease_lifecycle_service.update_lease(
            user_id=user_id, organization_id=org_id, lease_id=lease_id,
            notes=None, status=None, values=None, starts_on=starts_on,
        )


async def _stored_start(db: AsyncSession, user_id: uuid.UUID, org_id: uuid.UUID, lease_id: uuid.UUID) -> _dt.date | None:
    lease = await signed_lease_repo.get(db, lease_id=lease_id, user_id=user_id, organization_id=org_id)
    assert lease is not None
    return lease.starts_on


@pytest.mark.asyncio
async def test_a_lease_with_no_start_takes_one(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, ends_on=_dt.date(2027, 4, 30))
    await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) == _START


@pytest.mark.asyncio
async def test_a_start_already_set_is_never_changed(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=_dt.date(2026, 1, 1))
    with pytest.raises(InvalidLeaseStartError, match="already has a start date"):
        await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) == _dt.date(2026, 1, 1)


@pytest.mark.asyncio
async def test_a_start_after_the_end_is_refused(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, ends_on=_dt.date(2026, 4, 30))
    with pytest.raises(InvalidLeaseStartError, match="after the day the lease ends"):
        await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) is None


@pytest.mark.asyncio
async def test_a_start_on_the_end_day_is_accepted(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, ends_on=_START)
    await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) == _START


@pytest.mark.asyncio
async def test_a_terminated_lease_ends_when_the_host_ended_it_not_on_its_end_date(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(
        db, user_id, org_id, starts_on=None, ends_on=_dt.date(2027, 4, 30),
        status="terminated", ended_at=_dt.datetime(2026, 3, 1, 12, tzinfo=_dt.timezone.utc),
    )
    with pytest.raises(InvalidLeaseStartError, match="after the day the lease ends"):
        await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) is None


@pytest.mark.asyncio
async def test_a_start_with_values_in_one_edit_is_refused(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, status="draft")
    with patch.object(lease_lifecycle_service, "unit_of_work", _fake_uow_for(db)), pytest.raises(InvalidLeaseStartError, match="same edit"):
        await lease_lifecycle_service.update_lease(
            user_id=user_id, organization_id=org_id, lease_id=lease_id,
            notes=None, status=None, values={"MOVE-IN DATE": "2026-01-01"}, starts_on=_START,
        )
    assert await _stored_start(db, user_id, org_id, lease_id) is None


@pytest.mark.asyncio
async def test_a_start_with_a_status_change_in_one_edit_is_refused(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, ends_on=_dt.date(2027, 4, 30), status="active")
    with patch.object(lease_lifecycle_service, "unit_of_work", _fake_uow_for(db)), pytest.raises(InvalidLeaseStartError, match="same edit"):
        await lease_lifecycle_service.update_lease(
            user_id=user_id, organization_id=org_id, lease_id=lease_id,
            notes=None, status="terminated", values=None, starts_on=_dt.date(2027, 7, 15),
        )
    assert await _stored_start(db, user_id, org_id, lease_id) is None


@pytest.mark.asyncio
async def test_a_draft_takes_no_fill_in(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _lease(db, user_id, org_id, starts_on=None, status="draft")
    with pytest.raises(InvalidLeaseStartError, match="draft"):
        await _set_start(db, user_id, org_id, lease_id, _START)
    assert await _stored_start(db, user_id, org_id, lease_id) is None
