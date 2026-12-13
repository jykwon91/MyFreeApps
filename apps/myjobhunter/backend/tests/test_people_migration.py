"""The ``people261213`` migration, down to the old table and back up.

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

from app.models.application.application import Application
from app.models.company.company import Company

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "people261213_contacts_to_people.py"
)
_START = dt.datetime(2026, 1, 1, tzinfo=dt.timezone.utc)


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("people261213", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _old_contact(
    conn: Connection, ids: dict[str, uuid.UUID], *, age: int, linkedin_url: str | None,
) -> uuid.UUID:
    contact_id = uuid.uuid4()
    conn.execute(
        text(
            "INSERT INTO application_contacts "
            "(id, user_id, application_id, name, linkedin_url, role, created_at) "
            "VALUES (:id, :user_id, :application_id, 'Ada', :url, 'recruiter', :created)"
        ),
        {**ids, "id": contact_id, "url": linkedin_url, "created": _START + dt.timedelta(days=age)},
    )
    return contact_id


def _rows(conn: Connection, table: str) -> dict[uuid.UUID, Any]:
    return {row.id: row for row in conn.execute(text(f"SELECT * FROM {table}"))}


def _scalar(conn: Connection, sql: str, **params: Any) -> Any:
    return conn.execute(text(sql), params).scalar()


def _round_trip(conn: Connection, ids: dict[str, uuid.UUID], company_id: uuid.UUID) -> None:
    migration = _load_migration()
    owner = {"user_id": ids["user_id"], "application_id": ids["application_id"]}
    migration.downgrade()

    later = _old_contact(conn, owner, age=2, linkedin_url="linkedin.com/in/ada")
    first = _old_contact(conn, owner, age=1, linkedin_url="https://www.linkedin.com/in/Ada/?x=1")
    odd = _old_contact(conn, owner, age=3, linkedin_url="https://example.com/ada")
    bare = _old_contact(conn, owner, age=4, linkedin_url=None)
    conn.execute(
        text(
            "INSERT INTO audit_logs (table_name, record_id, operation) "
            "VALUES ('application_contacts', :id, 'INSERT')"
        ),
        {"id": str(first)},
    )

    migration.upgrade()

    people = _rows(conn, "people")
    assert set(people) == {first, later, odd, bare}
    assert {row.company_id for row in people.values()} == {company_id}
    assert people[first].linkedin_slug == "ada"
    assert people[later].linkedin_slug is None
    assert people[odd].linkedin_slug is None
    # Stored links are never rewritten.
    assert people[first].linkedin_url == "https://www.linkedin.com/in/Ada/?x=1"
    assert people[odd].linkedin_url == "https://example.com/ada"
    assert _scalar(conn, "SELECT table_name FROM audit_logs WHERE record_id = :id", id=str(first)) == "people"

    loose = uuid.uuid4()
    conn.execute(
        text(
            "INSERT INTO people (id, user_id, company_id, name, title, role, linkedin_url, linkedin_slug) "
            "VALUES (:id, :user_id, :company_id, 'Grace', 'Director', 'peer', "
            "'https://www.linkedin.com/in/grace/', 'grace')"
        ),
        {"id": loose, "user_id": ids["user_id"], "company_id": company_id},
    )
    conn.execute(text("UPDATE people SET title = 'Engineer', role = 'alumni' WHERE id = :id"), {"id": bare})

    migration.downgrade()

    contacts = _rows(conn, "application_contacts")
    assert set(contacts) == {first, later, odd, bare}
    assert contacts[bare].role == "other"
    assert loose in _rows(conn, "people_downgrade_archive")

    migration.upgrade()

    people = _rows(conn, "people")
    assert set(people) == {first, later, odd, bare, loose}
    assert (people[bare].title, people[bare].role) == ("Engineer", "alumni")
    assert people[loose].application_id is None
    assert (people[loose].title, people[loose].role, people[loose].linkedin_slug) == ("Director", "peer", "grace")
    assert people[first].linkedin_slug == "ada"
    assert _scalar(conn, "SELECT to_regclass('people_downgrade_archive')") is None


@pytest.mark.asyncio
async def test_keeps_every_row_down_and_up(
    db: AsyncSession, db_engine: AsyncEngine, user_factory: Callable[..., Any],
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    company = Company(user_id=user_id, name="Acme")
    db.add(company)
    await db.flush()
    application = Application(user_id=user_id, company_id=company.id, role_title="Engineer")
    db.add(application)
    await db.commit()
    ids = {"user_id": user_id, "application_id": application.id}

    def _run(conn: Connection) -> None:
        with Operations.context(MigrationContext.configure(conn)):
            _round_trip(conn, ids, company.id)

    async with db_engine.connect() as conn:
        transaction = await conn.begin()
        try:
            await conn.run_sync(_run)
        finally:
            await transaction.rollback()
