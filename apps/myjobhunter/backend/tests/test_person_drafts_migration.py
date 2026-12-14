"""The ``outreach261214`` migration, down and back up.

Everything runs in one transaction that is rolled back, so the shared test
database keeps its schema.
"""
from __future__ import annotations

import importlib.util
import uuid
from collections.abc import Callable
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.models.company.company import Company
from app.models.people.person import Person
from app.models.system.extraction_log import ExtractionLog

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "outreach261214_person_outreach_drafts.py"
)
_COLUMNS = {"connection_note", "follow_up_message"}


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("outreach261214", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _people_columns(conn: Connection) -> set[str]:
    sql = "SELECT column_name FROM information_schema.columns WHERE table_name = 'people'"
    return set(conn.execute(text(sql)).scalars())


def _logged_contexts(conn: Connection) -> list[str]:
    return list(conn.execute(text("SELECT context_type FROM extraction_logs")).scalars())


def _round_trip(conn: Connection, drafted: uuid.UUID) -> None:
    migration = _load_migration()

    migration.downgrade()

    assert not _COLUMNS & _people_columns(conn)
    assert list(conn.execute(text("SELECT id FROM people_draft_archive")).scalars()) == [drafted]
    # Usage already recorded for drafts survives the rollback.
    assert _logged_contexts(conn) == ["outreach_draft"]

    migration.upgrade()

    assert _COLUMNS <= _people_columns(conn)
    row = conn.execute(
        text("SELECT connection_note, follow_up_message FROM people WHERE id = :id"), {"id": drafted},
    ).one()
    assert tuple(row) == ("Hello Ada", "Thanks for connecting")
    assert _logged_contexts(conn) == ["outreach_draft"]
    assert conn.execute(text("SELECT to_regclass('people_draft_archive')")).scalar() is None


@pytest.mark.asyncio
async def test_keeps_drafts_and_usage_down_and_up(
    db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    company = Company(user_id=user_id, name="Acme")
    db.add(company)
    await db.flush()
    drafted = Person(
        user_id=user_id, company_id=company.id, name="Ada",
        connection_note="Hello Ada", follow_up_message="Thanks for connecting",
    )
    db.add_all([
        drafted,
        Person(user_id=user_id, company_id=company.id, name="Grace"),
        ExtractionLog(user_id=user_id, context_type="outreach_draft", model="m", status="success"),
    ])
    await db.commit()

    def _run(conn: Connection) -> None:
        with Operations.context(MigrationContext.configure(conn)):
            _round_trip(conn, drafted.id)

    async with db_engine.connect() as conn:
        transaction = await conn.begin()
        try:
            await conn.run_sync(_run)
        finally:
            await transaction.rollback()
