"""Migration 0004 against the models: frozen SQL matches, and it downgrades and upgrades cleanly.

Runs alembic in a subprocess (its env.py starts its own event loop), on the test database.
"""
from __future__ import annotations

import ast
import importlib.util
import os
import subprocess
import sys
from pathlib import Path
from types import ModuleType

from sqlalchemy import create_engine, inspect
from sqlalchemy.dialects import postgresql

from app.core.auto_retry_sql import auto_retryable_where_sql
from app.core.config import settings
from app.models.quick_list.entry import Entry

_BACKEND = Path(__file__).resolve().parents[1]
_MIGRATION = _BACKEND / "alembic" / "versions" / "0004_add_lists_entries_corrections.py"
_TABLES = {"quick_list", "entry", "category_correction"}
_RETRY_INDEX = "ix_entry_user_auto_retryable"


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("migration_0004", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _model_retry_predicate() -> str:
    index = next(ix for ix in Entry.__table__.indexes if ix.name == _RETRY_INDEX)
    where = index.dialect_options["postgresql"]["where"]
    return str(where.compile(dialect=postgresql.dialect()))


def test_the_migrations_frozen_retry_predicate_matches_the_model() -> None:
    migration = _load_migration()
    assert migration.AUTO_RETRY_WHERE == auto_retryable_where_sql()
    assert migration.AUTO_RETRY_WHERE == _model_retry_predicate()


def test_the_migration_imports_no_app_code() -> None:
    tree = ast.parse(_MIGRATION.read_text(encoding="utf-8"))
    imported: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported.extend(alias.name for alias in node.names)
        if isinstance(node, ast.ImportFrom) and node.module is not None:
            imported.append(node.module)
    assert [name for name in imported if name == "app" or name.startswith("app.")] == []


def _alembic(*args: str) -> None:
    env = {**os.environ, "PYTHONPATH": str(_BACKEND)}
    result = subprocess.run(
        [sys.executable, "-m", "alembic", *args], cwd=_BACKEND, env=env, capture_output=True, text=True,
    )
    assert result.returncode == 0, result.stderr


def _tables() -> set[str]:
    engine = create_engine(settings.database_url_sync)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def _index_predicate() -> str:
    engine = create_engine(settings.database_url_sync)
    try:
        with engine.connect() as conn:
            row = conn.exec_driver_sql(
                "SELECT pg_get_expr(i.indpred, i.indrelid) FROM pg_index i "
                "JOIN pg_class c ON c.oid = i.indexrelid WHERE c.relname = %(name)s",
                {"name": _RETRY_INDEX},
            ).one()
        return str(row[0])
    finally:
        engine.dispose()


def test_0004_downgrades_and_upgrades_cleanly() -> None:
    assert _TABLES <= _tables()
    predicate_before = _index_predicate()
    try:
        _alembic("downgrade", "0003")
        assert not (_TABLES & _tables())
    finally:
        _alembic("upgrade", "head")
    assert _TABLES <= _tables()
    assert _index_predicate() == predicate_before
