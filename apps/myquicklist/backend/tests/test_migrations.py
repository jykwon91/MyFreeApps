"""Migration 0004 against the models: frozen SQL matches, the indexes match, and it downgrades and upgrades cleanly.

The up/down/up run happens in a throwaway database this test creates under a unique
``ql_migration_test_`` name and removes afterwards, never in the database the app or
the other tests use. It skips, with the reason, when the role can't create databases.
Alembic runs in a subprocess (its env.py starts its own event loop) pointed at it.
"""
from __future__ import annotations

import ast
import importlib.util
import os
import subprocess
import sys
import uuid
from collections.abc import Iterator
from pathlib import Path
from types import ModuleType

import psycopg2
import pytest
from psycopg2 import errors, sql
from sqlalchemy import Table, create_engine, inspect
from sqlalchemy.dialects import postgresql
from sqlalchemy.engine import Connection, make_url
from sqlalchemy.schema import CreateIndex

from app.core.auto_retry_sql import auto_retryable_where_sql
from app.core.config import settings
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList

_BACKEND = Path(__file__).resolve().parents[1]
_MIGRATION = _BACKEND / "alembic" / "versions" / "0004_add_lists_entries_corrections.py"
_TABLES = {"quick_list", "entry", "category_correction"}
_RETRY_INDEX = "ix_entry_user_auto_retryable"
_SCRATCH_PREFIX = "ql_migration_test_"
_MODEL_TABLES: tuple[Table, ...] = (QuickList.__table__, Entry.__table__, CategoryCorrection.__table__)
_PARITY_NAME = "ql_parity_probe"
# Indexes on a table that back no constraint (a primary key or UniqueConstraint
# brings its own, which the model and migration both declare as constraints).
_PLAIN_INDEX_DEFS = (
    "SELECT i.relname, pg_get_indexdef(i.oid) FROM pg_index x "
    "JOIN pg_class i ON i.oid = x.indexrelid JOIN pg_class t ON t.oid = x.indrelid "
    "LEFT JOIN pg_constraint c ON c.conindid = i.oid "
    "WHERE t.relname = %(table)s AND c.oid IS NULL"
)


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


def _remove_scratch_database(cursor: psycopg2.extensions.cursor, name: str) -> None:
    """Remove the database ``scratch_database`` created; refuses any other name."""
    if not name.startswith(_SCRATCH_PREFIX) or name == make_url(settings.database_url_sync).database:
        raise RuntimeError(f"refusing to remove {name!r}: not this test's own scratch database")
    cursor.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))


@pytest.fixture()
def scratch_database() -> Iterator[tuple[str, str]]:
    """A new, empty database for this test only: (async URL, sync URL). Removed afterwards."""
    sync_url = make_url(settings.database_url_sync)
    name = f"{_SCRATCH_PREFIX}{uuid.uuid4().hex[:12]}"
    maintenance = psycopg2.connect(sync_url.set(database="postgres").render_as_string(hide_password=False))
    maintenance.autocommit = True
    try:
        with maintenance.cursor() as cursor:
            try:
                cursor.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
            except errors.InsufficientPrivilege:
                pytest.skip("the test role can't CREATE DATABASE, so there is no throwaway database to migrate")
        try:
            yield (
                make_url(settings.database_url).set(database=name).render_as_string(hide_password=False),
                sync_url.set(database=name).render_as_string(hide_password=False),
            )
        finally:
            with maintenance.cursor() as cursor:
                _remove_scratch_database(cursor, name)
    finally:
        maintenance.close()


def _alembic(database: tuple[str, str], *args: str) -> None:
    async_url, sync_url = database
    env = {**os.environ, "PYTHONPATH": str(_BACKEND), "DATABASE_URL": async_url, "DATABASE_URL_SYNC": sync_url}
    result = subprocess.run(
        [sys.executable, "-m", "alembic", *args], cwd=_BACKEND, env=env, capture_output=True, text=True,
    )
    assert result.returncode == 0, result.stderr


def _tables(sync_url: str) -> set[str]:
    engine = create_engine(sync_url)
    try:
        return set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def _index_predicate(sync_url: str) -> str:
    engine = create_engine(sync_url)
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


def test_0004_downgrades_and_upgrades_cleanly(scratch_database: tuple[str, str]) -> None:
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    assert _TABLES <= _tables(sync_url)
    predicate = _index_predicate(sync_url)

    _alembic(scratch_database, "downgrade", "0003")
    assert not (_TABLES & _tables(sync_url))

    _alembic(scratch_database, "upgrade", "head")
    assert _TABLES <= _tables(sync_url)
    assert _index_predicate(sync_url) == predicate


def _plain_index_defs(conn: Connection, table: str) -> dict[str, str]:
    """Each plain index's definition as Postgres prints it, with its own name blanked out."""
    rows = conn.exec_driver_sql(_PLAIN_INDEX_DEFS, {"table": table}).all()
    return {str(name): str(definition).replace(f" {name} ", " <index> ", 1) for name, definition in rows}


def _model_index_def(conn: Connection, index_ddl: str, name: str, table: str) -> str:
    """The model's index as Postgres prints it: built under a probe name, read back, then dropped."""
    conn.exec_driver_sql(index_ddl.replace(f" {name} ", f" {_PARITY_NAME} ", 1))
    definition = _plain_index_defs(conn, table)[_PARITY_NAME]
    conn.exec_driver_sql(f"DROP INDEX {_PARITY_NAME}")
    return definition


def test_the_migrations_indexes_match_the_models(scratch_database: tuple[str, str]) -> None:
    """Same index names, columns or expressions, uniqueness and predicates, normalized by Postgres itself."""
    _, sync_url = scratch_database
    _alembic(scratch_database, "upgrade", "head")
    engine = create_engine(sync_url)
    try:
        with engine.begin() as conn:
            for table in _MODEL_TABLES:
                migrated = _plain_index_defs(conn, table.name)
                modelled = {
                    str(index.name): _model_index_def(
                        conn,
                        str(CreateIndex(index).compile(dialect=postgresql.dialect())),
                        str(index.name),
                        table.name,
                    )
                    for index in table.indexes
                }
                assert migrated == modelled, table.name
            conn.rollback()
    finally:
        engine.dispose()
