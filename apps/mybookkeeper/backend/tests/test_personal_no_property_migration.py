"""The personal-has-no-property CHECK is never added over rows that break it, and none are cleared."""
import importlib.util
from pathlib import Path
from types import ModuleType

import pytest
import sqlalchemy as sa
from alembic.migration import MigrationContext
from alembic.operations import Operations

_MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "alembic" / "versions" / "persnoprop261201_personal_transactions_have_no_property.py"
)


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("persnoprop", _MIGRATION)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _engine(*rows: tuple[str, str | None, str | None]) -> sa.Engine:
    """(transaction_scope, property_id, deleted_at) rows in a bare transactions table."""
    engine = sa.create_engine("sqlite://")
    with engine.begin() as conn:
        conn.execute(sa.text(
            "CREATE TABLE transactions (transaction_scope TEXT, property_id TEXT, deleted_at TEXT)"
        ))
        for row in rows:
            conn.execute(sa.text("INSERT INTO transactions VALUES (:s, :p, :d)"), {"s": row[0], "p": row[1], "d": row[2]})
    return engine


def test_upgrade_refuses_and_counts_rows_including_soft_deleted() -> None:
    engine = _engine(
        ("personal", "p1", None),
        ("personal", "p2", "2026-01-01"),
        ("rental", "p3", None),
        ("personal", None, None),
    )
    module = _load()
    with engine.connect() as conn, Operations.context(MigrationContext.configure(conn)):
        with pytest.raises(RuntimeError, match=r"2 transaction\(s\).*never clears them"):
            module.upgrade()
    with engine.connect() as conn:
        kept = conn.execute(sa.text(
            "SELECT COUNT(*) FROM transactions WHERE transaction_scope = 'personal' AND property_id IS NOT NULL"
        )).scalar_one()
    assert kept == 2


def test_clean_data_counts_zero() -> None:
    engine = _engine(("personal", None, None), ("rental", "p1", None), ("business", "p2", "2026-01-01"))
    with engine.connect() as conn:
        assert conn.execute(_load()._COUNT_VIOLATIONS).scalar_one() == 0
