"""The ``linkedin261214`` migration, down and back up.

Everything runs in one transaction that is rolled back, so the shared test
database keeps its schema.
"""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType

import pytest
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine

from app.models.people.linkedin_connection import LinkedInConnection

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "linkedin261214_linkedin_connections.py"
)
_TABLE = "linkedin_connections"


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("linkedin261214", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _round_trip(conn: Connection) -> None:
    migration = _load_migration()
    migration.downgrade()
    assert not inspect(conn).has_table(_TABLE)

    migration.upgrade()
    inspector = inspect(conn)
    columns = {column["name"]: column["nullable"] for column in inspector.get_columns(_TABLE)}
    assert columns == {column.name: column.nullable for column in LinkedInConnection.__table__.columns}
    assert "email" not in columns
    assert {index["name"] for index in inspector.get_indexes(_TABLE)} == {
        index.name for index in LinkedInConnection.__table__.indexes
    }
    assert inspector.get_foreign_keys(_TABLE)[0]["options"] == {"ondelete": "CASCADE"}


@pytest.mark.asyncio
async def test_down_and_up(db_engine: AsyncEngine) -> None:
    def _run(conn: Connection) -> None:
        with Operations.context(MigrationContext.configure(conn)):
            _round_trip(conn)

    async with db_engine.connect() as conn:
        transaction = await conn.begin()
        try:
            await conn.run_sync(_run)
        finally:
            await transaction.rollback()
