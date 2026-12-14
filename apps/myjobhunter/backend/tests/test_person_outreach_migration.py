"""The ``followup261214`` migration, down and back up.

Everything runs in one transaction that is rolled back, so the shared test
database keeps its schema.
"""
from __future__ import annotations

import datetime as dt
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

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "followup261214_person_outreach_status.py"
)
_COLUMNS = {"status", "status_changed_at", "next_follow_up_on"}


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("followup261214", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _people_columns(conn: Connection) -> set[str]:
    sql = "SELECT column_name FROM information_schema.columns WHERE table_name = 'people'"
    return set(conn.execute(text(sql)).scalars())


def _round_trip(conn: Connection, tracked: uuid.UUID, untouched: uuid.UUID, gone: uuid.UUID) -> None:
    migration = _load_migration()

    migration.downgrade()

    assert not _COLUMNS & _people_columns(conn)
    archived = set(conn.execute(text("SELECT id FROM people_outreach_archive")).scalars())
    assert archived == {tracked, gone}
    # Deleting a person while rolled back takes the archived copy with them.
    conn.execute(text("DELETE FROM people WHERE id = :id"), {"id": gone})
    assert set(conn.execute(text("SELECT id FROM people_outreach_archive")).scalars()) == {tracked}

    migration.upgrade()

    assert _COLUMNS <= _people_columns(conn)
    rows = {
        row.id: row
        for row in conn.execute(text("SELECT id, status, status_changed_at, next_follow_up_on FROM people"))
    }
    assert (rows[tracked].status, rows[tracked].next_follow_up_on) == ("requested", dt.date(2026, 12, 21))
    assert rows[tracked].status_changed_at is not None
    assert (rows[untouched].status, rows[untouched].next_follow_up_on) == ("to_contact", None)
    assert conn.execute(text("SELECT to_regclass('people_outreach_archive')")).scalar() is None


@pytest.mark.asyncio
async def test_keeps_outreach_down_and_up(
    db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    company = Company(user_id=user_id, name="Acme")
    db.add(company)
    await db.flush()
    tracked = {
        "status": "requested",
        "status_changed_at": dt.datetime(2026, 12, 14, tzinfo=dt.timezone.utc),
        "next_follow_up_on": dt.date(2026, 12, 21),
    }
    people = [
        Person(user_id=user_id, company_id=company.id, name="Ada", **tracked),
        Person(user_id=user_id, company_id=company.id, name="Grace"),
        Person(user_id=user_id, company_id=company.id, name="Alan", status="closed"),
    ]
    db.add_all(people)
    await db.commit()

    def _run(conn: Connection) -> None:
        with Operations.context(MigrationContext.configure(conn)):
            _round_trip(conn, *(person.id for person in people))

    async with db_engine.connect() as conn:
        transaction = await conn.begin()
        try:
            await conn.run_sync(_run)
        finally:
            await transaction.rollback()
