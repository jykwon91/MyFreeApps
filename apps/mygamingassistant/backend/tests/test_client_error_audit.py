"""Stored error reports never reach audit_logs: their text and stacks come from anonymous callers."""
from __future__ import annotations

import uuid
from collections.abc import Iterator

import pytest
from platform_shared.core.audit import (
    register_audit_listeners,
    register_sensitive_fields,
    register_skip_fields,
    register_skip_tables,
    registered_audit_config,
    reset_registry,
)
from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import MGA_SENSITIVE_FIELDS, MGA_SKIP_FIELDS, MGA_SKIP_TABLES
from app.models.system.client_error_report import ClientErrorReport
from app.models.user.user import User

TABLE = "client_error_reports"


@pytest.fixture
def audit_listener() -> Iterator[None]:
    """The app's real audit configuration attached for one test, then detached.

    ``reset_registry`` also clears the import-time registry MGA's lifespan reads, so it is
    filled again afterwards for the tests that follow.
    """
    config = registered_audit_config()
    reset_registry()
    register_audit_listeners(config)
    yield
    reset_registry()
    register_sensitive_fields(MGA_SENSITIVE_FIELDS)
    register_skip_tables(MGA_SKIP_TABLES)
    register_skip_fields(MGA_SKIP_FIELDS)


def test_the_app_registers_the_reports_table_as_skipped() -> None:
    assert TABLE in registered_audit_config().skip_tables


async def test_storing_a_report_writes_no_audit_row(db: AsyncSession, audit_listener: None) -> None:
    db.add(ClientErrorReport(
        id=uuid.uuid4(), user_id=None, platform="android", kind="handled",
        message="audit-probe-message", stack="at secretFrame (app.js:1:1)",
    ))
    await db.flush()

    rows = (await db.execute(select(AuditLog).where(AuditLog.table_name == TABLE))).scalars().all()
    assert rows == []


async def test_the_listener_in_this_fixture_really_audits_other_tables(db: AsyncSession, audit_listener: None) -> None:
    """Control: the listener is attached, so the empty result above means the table is skipped."""

    db.add(User(
        id=uuid.uuid4(), email=f"audit-control-{uuid.uuid4().hex[:8]}@example.com",
        hashed_password="$2b$12$fakehashfortestingonly1234", is_active=True, is_verified=True, is_superuser=False,
    ))
    await db.flush()

    rows = (await db.execute(select(AuditLog).where(AuditLog.table_name == "user"))).scalars().all()
    assert rows
