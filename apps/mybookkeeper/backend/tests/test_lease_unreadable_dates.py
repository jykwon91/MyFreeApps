"""A lease whose move-in date is filled in but unreadable is refused, never stored with no start.

The lease with no start ranks oldest and, with no end, holds every date, so every
payment after the tenant moves house lands in the house-conflict review queue.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.core.permissions import require_write_access
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization_member import OrgRole
from app.repositories.leases import (
    lease_template_placeholder_repo,
    lease_template_repo,
    signed_lease_repo,
)
from app.services.leases import lease_lifecycle_service
from app.services.leases._lease_helpers import UnreadableLeaseDateError


def _fake_uow_for(session: AsyncSession):
    @asynccontextmanager
    async def _uow():
        yield session
    return _uow


async def _seed(db: AsyncSession, user_id: uuid.UUID, org_id: uuid.UUID) -> tuple[uuid.UUID, uuid.UUID]:
    applicant = Applicant(organization_id=org_id, user_id=user_id, stage="lease_signed", legal_name="Tenant")
    db.add(applicant)
    template = await lease_template_repo.create(db, user_id=user_id, organization_id=org_id, name="T")
    await lease_template_placeholder_repo.create(
        db, template_id=template.id, key="MOVE-IN DATE", display_label="Move-in", input_type="date",
        required=False, default_source=None, computed_expr=None, display_order=0,
    )
    await db.flush()
    return applicant.id, template.id


async def _create(db: AsyncSession, move_in: str, *, user_id: uuid.UUID, org_id: uuid.UUID) -> uuid.UUID:
    applicant_id, template_id = await _seed(db, user_id, org_id)
    with patch.object(lease_lifecycle_service, "unit_of_work", _fake_uow_for(db)):
        created = await lease_lifecycle_service.create_lease(
            user_id=user_id, organization_id=org_id, template_ids=[template_id],
            applicant_id=applicant_id, listing_id=None, values={"MOVE-IN DATE": move_in},
        )
    return created.id


@pytest.mark.asyncio
async def test_a_spelled_out_move_in_date_becomes_the_lease_start(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _create(db, "May 1, 2026", user_id=user_id, org_id=org_id)
    lease = await signed_lease_repo.get(db, lease_id=lease_id, user_id=user_id, organization_id=org_id)
    assert lease is not None and lease.starts_on == _dt.date(2026, 5, 1)


@pytest.mark.asyncio
async def test_an_unreadable_move_in_date_creates_no_lease(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    with pytest.raises(UnreadableLeaseDateError):
        await _create(db, "05/01/2026", user_id=user_id, org_id=org_id)
    assert (await db.execute(select(SignedLease))).scalars().all() == []


@pytest.mark.asyncio
async def test_editing_a_draft_to_an_unreadable_date_changes_nothing(db: AsyncSession) -> None:
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    lease_id = await _create(db, "2026-05-01", user_id=user_id, org_id=org_id)
    with patch.object(lease_lifecycle_service, "unit_of_work", _fake_uow_for(db)), pytest.raises(UnreadableLeaseDateError):
        await lease_lifecycle_service.update_lease(
            user_id=user_id, organization_id=org_id, lease_id=lease_id,
            notes=None, status=None, values={"MOVE-IN DATE": "soon"},
        )
    lease = await signed_lease_repo.get(db, lease_id=lease_id, user_id=user_id, organization_id=org_id)
    assert lease is not None and lease.starts_on == _dt.date(2026, 5, 1)
    assert lease.values == {"MOVE-IN DATE": "2026-05-01"}


def _ctx() -> RequestContext:
    return RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role=OrgRole.OWNER)


# Fixed, not random: pytest-xdist workers must collect identical test ids.
_LEASE_ID = "5b07bb9a-5a8f-436c-9433-7d0a91a68fde"


@pytest.mark.parametrize(("method", "path", "target", "body"), [
    ("post", "/signed-leases", "create_lease", {
        "template_ids": [str(uuid.uuid4())], "applicant_id": str(uuid.uuid4()), "values": {"MOVE-IN DATE": "x"},
    }),
    ("patch", f"/signed-leases/{_LEASE_ID}", "update_lease", {"values": {"MOVE-IN DATE": "x"}}),
])
def test_the_routes_answer_422_with_the_reason(method: str, path: str, target: str, body: dict) -> None:
    app.dependency_overrides[require_write_access] = _ctx
    try:
        error = UnreadableLeaseDateError(["MOVE-IN DATE"])
        with patch(f"app.services.leases.signed_lease_service.{target}", new=AsyncMock(side_effect=error)):
            response = getattr(TestClient(app), method)(path, json=body)
    finally:
        app.dependency_overrides.pop(require_write_access, None)
    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail["code"] == "UNREADABLE_LEASE_DATE"
    assert detail["keys"] == ["MOVE-IN DATE"]
