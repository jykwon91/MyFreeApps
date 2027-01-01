"""Filling in a lease's start date and importing one, through the HTTP routes on a real Postgres: the rules, who may, and two at once."""
from __future__ import annotations

import asyncio
import datetime as _dt
import uuid
from contextlib import asynccontextmanager
from io import BytesIO
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import select, text

from app.core.audit import AUDIT_CONFIG
from app.core.context import RequestContext
from app.core.permissions import current_org_member
from app.main import app
from app.models.applicants.applicant import Applicant
from app.models.leases.signed_lease import SignedLease
from app.models.organization.organization_member import OrgRole
from app.repositories.leases import signed_lease_repo
from app.services.leases import lease_import_service, lease_lifecycle_service
from platform_shared.testing.audit_erasure import audit_listener_attached
from tests.transaction_postgres_support import POSTGRES_URL, open_workspace, requires_postgres

pytestmark = [requires_postgres, pytest.mark.asyncio]


def _uow(sessions):
    @asynccontextmanager
    async def uow():
        async with sessions() as db, db.begin():
            yield db
    return uow


@asynccontextmanager
async def _wired(ws, role=OrgRole.OWNER, user_id=None):
    ctx = RequestContext(organization_id=ws.org_id, user_id=user_id or ws.user_id, org_role=role)
    app.dependency_overrides[current_org_member] = lambda: ctx
    uow = _uow(ws.sessions)
    with patch.object(lease_lifecycle_service, "unit_of_work", uow), patch.object(lease_import_service, "unit_of_work", uow):
        try:
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as client:
                yield client
        finally:
            app.dependency_overrides.pop(current_org_member, None)


async def _lease(ws, *, starts_on=None, ends_on=None) -> tuple[uuid.UUID, uuid.UUID]:
    applicant_id, lease_id = uuid.uuid4(), uuid.uuid4()
    async with ws.sessions() as db, db.begin():
        db.add(Applicant(id=applicant_id, organization_id=ws.org_id, user_id=ws.user_id, stage="lease_signed", legal_name="Sam"))
        await db.flush()
        db.add(SignedLease(id=lease_id, user_id=ws.user_id, organization_id=ws.org_id, applicant_id=applicant_id,
                           property_id=ws.old_house, kind="imported", status="signed", starts_on=starts_on, ends_on=ends_on))
    return lease_id, applicant_id


async def _start(ws, lease_id):
    async with ws.sessions() as db:
        return (await db.execute(select(SignedLease.starts_on).where(SignedLease.id == lease_id))).scalar_one()


async def test_fill_in_rules_over_http() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        no_start, _ = await _lease(ws, ends_on=_dt.date(2026, 4, 30))
        has_start, _ = await _lease(ws, starts_on=_dt.date(2026, 1, 1))
        async with _wired(ws) as client:
            r = await client.patch(f"/signed-leases/{no_start}", json={"starts_on": "2026-05-01"})
            assert r.status_code == 422 and "after the day the lease ends" in r.json()["detail"], r.text
            r = await client.patch(f"/signed-leases/{no_start}", json={"starts_on": "2026-04-30"})
            assert r.status_code == 200 and r.json()["starts_on"] == "2026-04-30", r.text
            r = await client.patch(f"/signed-leases/{no_start}", json={"starts_on": "2026-04-01"})
            assert r.status_code == 422 and "already has a start" in r.json()["detail"], r.text
            r = await client.patch(f"/signed-leases/{has_start}", json={"starts_on": "2026-02-01"})
            assert r.status_code == 422
            r = await client.patch(f"/signed-leases/{has_start}", json={"starts_on": None})
            assert r.status_code == 200 and r.json()["starts_on"] == "2026-01-01"
            r = await client.patch(f"/signed-leases/{has_start}", json={"starts_on": "2026-13-01"})
            assert r.status_code == 422
        assert await _start(ws, has_start) == _dt.date(2026, 1, 1)


async def test_viewer_and_other_org_cannot_fill_in() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        lease_id, _ = await _lease(ws)
        async with _wired(ws, role=OrgRole.VIEWER) as client:
            r = await client.patch(f"/signed-leases/{lease_id}", json={"starts_on": "2026-05-01"})
            assert r.status_code == 403, r.text
        async with open_workspace(POSTGRES_URL) as other:
            async with _wired(other) as client:
                r = await client.patch(f"/signed-leases/{lease_id}", json={"starts_on": "2026-05-01"})
                assert r.status_code == 404, r.text
        assert await _start(ws, lease_id) is None


async def test_a_start_sent_with_a_status_change_is_refused_and_nothing_is_written() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        lease_id, _ = await _lease(ws, ends_on=_dt.date(2027, 4, 30))
        async with _wired(ws) as client:
            r = await client.patch(f"/signed-leases/{lease_id}", json={"status": "terminated", "starts_on": "2027-07-15"})
            assert r.status_code == 422 and "same edit" in r.json()["detail"], r.text
        assert await _start(ws, lease_id) is None
        async with ws.sessions() as db:
            assert (await db.execute(select(SignedLease.status).where(SignedLease.id == lease_id))).scalar_one() == "signed"


async def test_two_fill_ins_at_once_one_wins() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        lease_id, _ = await _lease(ws)
        original = signed_lease_repo.update_lease

        async def slow_update(*args, **kwargs):
            await asyncio.sleep(0.4)
            return await original(*args, **kwargs)

        with patch.object(signed_lease_repo, "update_lease", slow_update):
            async with _wired(ws) as client:
                a, b = await asyncio.gather(
                    client.patch(f"/signed-leases/{lease_id}", json={"starts_on": "2026-01-01"}),
                    client.patch(f"/signed-leases/{lease_id}", json={"starts_on": "2026-02-01"}),
                )
        codes = sorted([a.status_code, b.status_code])
        assert codes == [200, 422], (a.text, b.text)
        winner = a if a.status_code == 200 else b
        assert (await _start(ws, lease_id)).isoformat() == winner.json()["starts_on"]


async def test_fill_in_writes_an_audit_row() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        lease_id, _ = await _lease(ws)
        with audit_listener_attached(AUDIT_CONFIG):
            async with _wired(ws) as client:
                r = await client.patch(f"/signed-leases/{lease_id}", json={"starts_on": "2026-05-01"})
                assert r.status_code == 200
        async with ws.sessions() as db:
            rows = (await db.execute(text(
                "select table_name, field_name, old_value, new_value from audit_logs where record_id = :id"
            ), {"id": str(lease_id)})).all()
        assert any(r.field_name == "starts_on" and r.new_value and "2026-05-01" in r.new_value for r in rows), rows


async def test_import_needs_a_start_on_postgres() -> None:
    async with open_workspace(POSTGRES_URL) as ws:
        _, applicant_id = await _lease(ws, starts_on=_dt.date(2025, 1, 1))
        async with _wired(ws) as client:
            files = [("files", ("lease.pdf", BytesIO(b"%PDF-1.4\n%%EOF"), "application/pdf"))]
            r = await client.post("/signed-leases/import", data={"applicant_id": str(applicant_id), "property_id": str(ws.old_house)}, files=files)
            assert r.status_code == 422
            files = [("files", ("lease.pdf", BytesIO(b"%PDF-1.4\n%%EOF"), "application/pdf"))]
            r = await client.post("/signed-leases/import", data={"applicant_id": str(applicant_id), "property_id": str(ws.old_house), "starts_on": ""}, files=files)
            assert r.status_code == 422
