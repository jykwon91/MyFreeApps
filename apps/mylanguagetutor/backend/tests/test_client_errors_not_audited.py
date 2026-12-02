"""A stored client error report writes no ``audit_logs`` row.

Anyone can send a report signed out, so its message and stack are anonymous free text. The audit listener
copies every new row field by field, and an audit row outlives the 30-day prune (a Core delete, which audits
nothing) and the account's deletion. ``client_error_reports`` is a skip table so none is written.

ASGITransport doesn't run the lifespan, so the listener is attached here with a configuration and detached
afterwards, as in ``test_tutor_turn_audit_masking.py``. The test database is the one the other tests use; the
report and every audit row written are deleted at the end.
"""
from __future__ import annotations

import dataclasses

from httpx import ASGITransport, AsyncClient
from platform_shared.core.audit_config import AuditConfig
from platform_shared.db.models.audit_log import AuditLog
from platform_shared.testing.audit_erasure import audit_listener_attached
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker
from sqlalchemy import delete, func, select

from app.api import client_errors
from app.core.audit import AUDIT_CONFIG
from app.db.session import unit_of_work
from app.main import app
from app.models.system.client_error_report import ClientErrorReport

_TABLE = ClientErrorReport.__tablename__
_REPORT = {
    "platform": "ios",
    "kind": "handled",
    "message": "Network request failed",
    "stack": "Error: Network request failed\n    at fetchSessions (sessions.ts:41)",
    "screen": "/sessions",
    "tags": {"operation": "list_sessions"},
}


async def _send_one_report_with_listener(config: AuditConfig) -> tuple[int, int]:
    """Send a signed-out report with the listener attached under ``config``.

    Returns how many reports it stored and how many ``audit_logs`` rows for the table appeared.
    """
    marker = scrub_proof_marker("audit-skip")
    async with unit_of_work() as db:
        last_audit_id = (await db.execute(select(func.coalesce(func.max(AuditLog.id), 0)))).scalar_one()
    client_errors.limits.reset()
    try:
        with audit_listener_attached(config):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http:
                response = await http.post("/errors", json={**_REPORT, "message": marker})
        assert response.status_code == 204, response.text
        async with unit_of_work() as db:
            stored = (await db.execute(
                select(func.count()).select_from(ClientErrorReport).where(ClientErrorReport.message == marker)
            )).scalar_one()
            audit_rows = (await db.execute(
                select(func.count()).select_from(AuditLog).where(
                    AuditLog.id > last_audit_id, AuditLog.table_name == _TABLE,
                )
            )).scalar_one()
        return stored, audit_rows
    finally:
        client_errors.limits.reset()
        async with unit_of_work() as db:
            await db.execute(delete(ClientErrorReport).where(ClientErrorReport.message == marker))
            await db.execute(delete(AuditLog).where(AuditLog.id > last_audit_id, AuditLog.table_name == _TABLE))


async def test_the_app_audit_config_writes_no_audit_row_for_a_report() -> None:
    stored, audit_rows = await _send_one_report_with_listener(AUDIT_CONFIG)

    assert stored == 1
    assert audit_rows == 0


async def test_without_the_skip_each_report_would_be_copied_into_audit_logs() -> None:
    """The control: the same request under a configuration that doesn't skip the table writes audit rows,
    so the test above fails if the skip is ever lost rather than passing on a listener that isn't attached."""
    unskipped = dataclasses.replace(AUDIT_CONFIG, skip_tables=AUDIT_CONFIG.skip_tables - {_TABLE})

    stored, audit_rows = await _send_one_report_with_listener(unskipped)

    assert stored == 1
    assert audit_rows > 0
