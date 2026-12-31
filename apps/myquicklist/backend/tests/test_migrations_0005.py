"""Migration 0005 (daily_usage_counters, review_account) against the models: frozen, matching, reversible.

Uses the throwaway-database helpers of ``test_migrations`` (its fixture is imported by name, so
pytest finds it here).
"""
from __future__ import annotations

import ast
from pathlib import Path

from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.db.models.review_account import ReviewAccount
from sqlalchemy import Table, create_engine, inspect
from sqlalchemy.dialects import postgresql

from test_migrations import _alembic, _tables, scratch_database  # noqa: F401

_MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0005_add_daily_usage_counters.py"
_MODEL_TABLES: tuple[Table, ...] = (DailyUsageCounter.__table__, ReviewAccount.__table__)
_TABLES = {table.name for table in _MODEL_TABLES}


def test_the_migration_imports_no_app_code() -> None:
    tree = ast.parse(_MIGRATION.read_text(encoding="utf-8"))
    imported: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module is not None:
            imported.append(node.module)
    assert [name for name in imported if name == "app" or name.startswith("app.")] == []


def test_0005_downgrades_and_upgrades_cleanly(scratch_database: tuple[str, str]) -> None:  # noqa: F811
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    assert _TABLES <= _tables(sync_url)

    _alembic(scratch_database, "downgrade", "0004")
    assert not (_TABLES & _tables(sync_url))

    _alembic(scratch_database, "upgrade", "head")
    assert _TABLES <= _tables(sync_url)


def test_the_migrated_columns_match_the_models(scratch_database: tuple[str, str]) -> None:  # noqa: F811
    """Names, types, nullability, primary keys and the review marker's cascading foreign key."""
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    engine = create_engine(sync_url)
    try:
        inspector = inspect(engine)
        dialect = postgresql.dialect()
        for table in _MODEL_TABLES:
            migrated = {
                column["name"]: (column["type"].compile(dialect=dialect), column["nullable"])
                for column in inspector.get_columns(table.name)
            }
            modelled = {column.name: (column.type.compile(dialect=dialect), column.nullable) for column in table.columns}
            assert migrated == modelled, table.name
            primary_key = inspector.get_pk_constraint(table.name)["constrained_columns"]
            assert primary_key == [column.name for column in table.primary_key.columns], table.name
        foreign_keys = inspector.get_foreign_keys(ReviewAccount.__tablename__)
        assert [(fk["constrained_columns"], fk["referred_table"], fk["options"].get("ondelete")) for fk in foreign_keys] == [
            (["user_id"], "user", "CASCADE")
        ]
    finally:
        engine.dispose()
