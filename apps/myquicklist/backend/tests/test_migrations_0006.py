"""Migration 0006 (operator_seed) against the model: frozen, matching, reversible.

Uses the throwaway-database helpers of ``test_migrations`` (its fixture is imported by name, so
pytest finds it here).
"""
from __future__ import annotations

import ast
from pathlib import Path

from platform_shared.db.models.operator_seed import OperatorSeed
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.dialects import postgresql

from test_migrations import _alembic, _tables, scratch_database  # noqa: F401

_MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0006_add_operator_seed.py"
_TABLE = OperatorSeed.__tablename__


def test_the_migration_imports_no_app_code() -> None:
    tree = ast.parse(_MIGRATION.read_text(encoding="utf-8"))
    imported: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module is not None:
            imported.append(node.module)
    assert [name for name in imported if name == "app" or name.startswith("app.")] == []


def test_0006_downgrades_and_upgrades_cleanly(scratch_database: tuple[str, str]) -> None:  # noqa: F811
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    assert _TABLE in _tables(sync_url)

    _alembic(scratch_database, "downgrade", "0005")
    assert _TABLE not in _tables(sync_url)

    _alembic(scratch_database, "upgrade", "head")
    assert _TABLE in _tables(sync_url)


def test_the_migrated_table_matches_the_model_and_starts_empty(scratch_database: tuple[str, str]) -> None:  # noqa: F811
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    engine = create_engine(sync_url)
    try:
        dialect = postgresql.dialect()
        migrated = {
            column["name"]: (column["type"].compile(dialect=dialect), column["nullable"])
            for column in inspect(engine).get_columns(_TABLE)
        }
        table = OperatorSeed.__table__
        assert migrated == {column.name: (column.type.compile(dialect=dialect), column.nullable) for column in table.columns}
        assert inspect(engine).get_pk_constraint(_TABLE)["constrained_columns"] == ["id"]
        with engine.connect() as connection:
            assert connection.execute(text(f"SELECT count(*) FROM {_TABLE}")).scalar_one() == 0
    finally:
        engine.dispose()
