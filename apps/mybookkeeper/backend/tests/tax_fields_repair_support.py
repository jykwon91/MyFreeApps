"""Shared by the tests of the migration that repairs the tax fields of refiled rows.

``run_repair`` runs the migration's ``upgrade`` or ``downgrade`` on a session's
connection; ``run_repair_for`` runs the repair for one workspace only, so a
shared Postgres's other rows are never touched. Rows and audit entries are
built here so the same histories run against the SQLite schema built from the
models and against a real Postgres.
"""
from __future__ import annotations

import importlib.util
import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

from platform_shared.db.models.audit_log import AuditLog
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.models.transactions.transaction import Transaction

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent / "alembic" / "versions"
    / "taxfollowcat261201_repair_tax_fields_of_refiled_rows.py"
)
LINE_7 = "line_7_cleaning_maintenance"
CREATED_AT = datetime(2026, 6, 15, 9, 0, tzinfo=timezone.utc)


def load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("taxfollowcat261201", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def run_repair(db: AsyncSession, step: str = "upgrade") -> None:
    module = load_migration()

    def run(session: Session) -> None:
        with patch.object(module, "op", SimpleNamespace(get_bind=session.connection)):
            getattr(module, step)()

    await db.run_sync(run)
    db.expire_all()


async def run_repair_for(db: AsyncSession, organization_id: uuid.UUID) -> None:
    module = load_migration()
    await db.run_sync(lambda session: module.repair_tax_fields(session.connection(), organization_id=organization_id))
    db.expire_all()


def at(minutes: float) -> datetime:
    """A moment ``minutes`` after the row was created."""
    return CREATED_AT + timedelta(minutes=minutes)


def stale_row(organization_id: uuid.UUID, user_id: uuid.UUID, **fields: object) -> Transaction:
    """An approved rental bank row filed as cleaning, whose tax fields never followed.

    ``fields`` override any column. On its own it has no audit history, so it
    still has the tax fields it was created with; pair it with ``refiled``.
    """
    values: dict[str, object] = {
        "id": uuid.uuid4(),
        "organization_id": organization_id,
        "user_id": user_id,
        "transaction_date": date(2026, 6, 15),
        "tax_year": 2026,
        "vendor": "Acme Cleaners",
        "amount": Decimal("100.00"),
        "transaction_type": "expense",
        "category": "cleaning_expense",
        "tags": ["cleaning_expense"],
        "tax_relevant": False,
        "schedule_e_line": None,
        "transaction_scope": "rental",
        "status": "approved",
        "extraction_id": None,
        "is_manual": False,
        "created_at": CREATED_AT,
    }
    values.update(fields)
    return Transaction(**values)


def audit(
    txn: Transaction, field: str, old_value: str | None, new_value: str | None,
    changed_at: datetime, changed_by: uuid.UUID | None = None,
) -> AuditLog:
    """An UPDATE of one field of ``txn``, as the audit listener writes it."""
    return AuditLog(
        table_name="transactions", record_id=str(txn.id), operation="UPDATE", field_name=field,
        old_value=old_value, new_value=new_value, changed_at=changed_at,
        changed_by=str(changed_by) if changed_by else None,
    )


def refiled(
    txn: Transaction, changed_at: datetime = at(10), changed_by: uuid.UUID | None = None,
    old_category: str = "uncategorized",
) -> AuditLog:
    """The audit entry of ``txn``'s category changing to the one it holds."""
    return audit(txn, "category", old_category, txn.category, changed_at, changed_by)
