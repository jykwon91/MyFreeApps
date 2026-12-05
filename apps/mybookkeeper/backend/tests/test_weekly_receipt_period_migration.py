"""The repair moves open weekly receipts onto the rent week, and nothing else.

The MBK suite has no Postgres fixture, so this runs the migration on SQLite.
"""
from __future__ import annotations

import datetime as _dt
import importlib.util
from pathlib import Path

import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

_MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "alembic" / "versions" / "weeklyrcpt261205_repair_open_weekly_receipt_periods.py"
)
_SCHEMA = (
    "CREATE TABLE transactions (id TEXT, transaction_date DATE)",
    "CREATE TABLE rent_schedules (applicant_id TEXT, organization_id TEXT, cadence TEXT,"
    " start_date DATE, end_date DATE, deleted_at TIMESTAMP, created_at TIMESTAMP)",
    "CREATE TABLE signed_leases (id TEXT, starts_on DATE, ends_on DATE, deleted_at TIMESTAMP)",
    "CREATE TABLE pending_rent_receipts (id TEXT, transaction_id TEXT, applicant_id TEXT,"
    " organization_id TEXT, signed_lease_id TEXT, period_start_date DATE, period_end_date DATE,"
    " status TEXT, deleted_at TIMESTAMP, updated_at TIMESTAMP)",
)
_MONTH = ("2026-11-01", "2026-11-30")


def test_only_open_receipts_of_weekly_payers_are_repaired() -> None:
    spec = importlib.util.spec_from_file_location("weeklyrcpt", _MIGRATION)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    engine = sa.create_engine("sqlite://")
    rows = {
        "weekly": ("sonu", "pending"),
        "sent": ("sonu", "sent"),
        "monthly": ("nicole", "pending"),
    }
    with engine.begin() as conn:
        for statement in _SCHEMA:
            conn.execute(sa.text(statement))
        conn.execute(sa.text(
            "INSERT INTO rent_schedules VALUES ('sonu', 'org', 'weekly', '2026-08-09', '2027-02-06', NULL, NULL),"
            " ('nicole', 'org', 'monthly', '2026-10-15', NULL, NULL, NULL)"
        ))
        for name, (applicant, status) in rows.items():
            conn.execute(sa.text("INSERT INTO transactions VALUES (:id, '2026-11-30')"), {"id": name})
            conn.execute(sa.text(
                "INSERT INTO pending_rent_receipts VALUES"
                " (:id, :id, :applicant, 'org', NULL, :start, :end, :status, NULL, NULL)"
            ), {"id": name, "applicant": applicant, "status": status, "start": _MONTH[0], "end": _MONTH[1]})

        with Operations.context(MigrationContext.configure(conn)):
            module.upgrade()

        periods = {
            row.id: (str(row.period_start_date), str(row.period_end_date))
            for row in conn.execute(sa.text("SELECT * FROM pending_rent_receipts"))
        }
    assert periods == {
        "weekly": (_dt.date(2026, 11, 29).isoformat(), _dt.date(2026, 12, 5).isoformat()),
        "sent": _MONTH,
        "monthly": _MONTH,
    }
