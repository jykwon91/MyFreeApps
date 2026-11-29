"""GET /users/me/export holds the user's own error reports, without their stacks."""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.client_error_report import ClientErrorReport


def _report(user_id: uuid.UUID | None, message: str) -> ClientErrorReport:
    return ClientErrorReport(
        id=uuid.uuid4(), user_id=user_id, platform="ios", kind="handled",
        message=message, stack="at secretFrame (app.js:1:1)", screen="/home",
    )


@pytest.mark.asyncio
async def test_the_export_has_the_users_own_reports_without_stacks(
    db: AsyncSession, user_factory, as_user,
) -> None:
    user = await user_factory()
    other = await user_factory()
    reports = [
        _report(uuid.UUID(str(user["id"])), "mine"),
        _report(uuid.UUID(str(other["id"])), "someone else's"),
        _report(None, "signed out"),
    ]
    db.add_all(reports)
    await db.flush()
    try:
        async with await as_user(user) as authed:
            response = await authed.get("/users/me/export")
    finally:
        # The request commits the shared session, so the rollback can't remove these.
        await db.execute(delete(ClientErrorReport).where(ClientErrorReport.id.in_([r.id for r in reports])))
        await db.commit()

    assert response.status_code == 200, response.text
    [report] = response.json()["client_error_reports"]
    assert report["message"] == "mine"
    assert report["screen"] == "/home"
    assert "stack" not in report
    assert "secretFrame" not in response.text
