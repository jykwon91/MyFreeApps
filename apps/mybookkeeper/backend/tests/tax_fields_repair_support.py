"""Shared by the tests of the migration that repairs the tax fields of refiled rows.

``run_repair`` runs the migration's ``upgrade`` or ``downgrade`` on a session's
connection, so the same assertions run against the SQLite schema built from the
models and against a real Postgres.
"""
from __future__ import annotations

import importlib.util
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.models.transactions.transaction import Transaction

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent / "alembic" / "versions"
    / "taxfollowcat261201_repair_tax_fields_of_refiled_rows.py"
)
LINE_7 = "line_7_cleaning_maintenance"
PERSON_FILED_AT = datetime(2026, 6, 1, tzinfo=timezone.utc)


def load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("taxfollowcat261201", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def run_repair(db: AsyncSession, step: str = "upgrade") -> None:
    module = load_migration()

    def run(session: Session) -> None:
        with patch.object(module, "op", SimpleNamespace(get_bind=session.connection, execute=session.connection().exec_driver_sql)):
            getattr(module, step)()

    await db.run_sync(run)
    db.expire_all()


def stale_row(organization_id: uuid.UUID, user_id: uuid.UUID, **fields: object) -> Transaction:
    """A bank row a person filed as cleaning, whose tax fields never followed; ``fields`` override any column."""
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
        "filed_by_person_at": PERSON_FILED_AT,
        "extraction_id": None,
        "is_manual": False,
    }
    values.update(fields)
    return Transaction(**values)
