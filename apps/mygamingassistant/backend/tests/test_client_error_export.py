"""The account export holds the user's own error reports, without their stacks."""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.client_error_report import ClientErrorReport
from app.models.user.user import User
from app.services.user.account_service import build_export


def _user() -> User:
    return User(
        id=uuid.uuid4(),
        email=f"export-{uuid.uuid4().hex[:12]}@example.com",
        hashed_password="$2b$12$fakehashfortestingonly1234",
        is_active=True,
        is_verified=True,
        is_superuser=False,
    )


def _report(user_id: uuid.UUID | None, message: str) -> ClientErrorReport:
    return ClientErrorReport(
        id=uuid.uuid4(), user_id=user_id, platform="android", kind="handled",
        message=message, stack="at secretFrame (app.js:1:1)", screen="/home",
    )


@pytest.mark.asyncio
async def test_the_export_has_the_users_own_reports_without_stacks(db: AsyncSession) -> None:
    user, other = _user(), _user()
    db.add_all([user, other])
    await db.flush()
    db.add_all([_report(user.id, "mine"), _report(other.id, "someone else's"), _report(None, "signed out")])
    await db.flush()

    export = await build_export(db, user)

    [report] = export["client_error_reports"]
    assert report["message"] == "mine"
    assert report["screen"] == "/home"
    assert "stack" not in report
    assert "secretFrame" not in str(export)
