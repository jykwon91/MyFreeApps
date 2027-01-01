"""The ``tsnotnull261230`` migration fills NULL timestamps before it sets NOT NULL, on a database of its own.

The migration takes ``ACCESS EXCLUSIVE`` on four tables (until the test rolls back), which would deadlock with
other xdist workers writing them on the shared ``MBK_TEST_POSTGRES_URL`` database, so this runs in a private
database migrated to head (``migrated_private_database``). Needs ``MBK_TEST_POSTGRES_URL`` and a role with
``CREATEDB``; skipped without the URL.
"""
import importlib.util
import uuid
from collections.abc import Callable, Iterator
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncConnection

from tests.private_postgres_database import migrated_private_database
from tests.transaction_postgres_support import POSTGRES_URL, Workspace, open_workspace, requires_postgres

pytestmark = requires_postgres

MIGRATION_FILE = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "tsnotnull261230_timestamps_not_null.py"
TABLES = ("activities", "classification_rules", "tax_profiles", "tax_year_profiles")
CREATED = datetime(2026, 5, 1, 9, 0, tzinfo=timezone.utc)
UPDATED = datetime(2026, 6, 1, 12, 0, tzinfo=timezone.utc)


@pytest.fixture(scope="module")
def private_database_url() -> Iterator[str]:
    with migrated_private_database(POSTGRES_URL or "") as url:
        yield url


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("tsnotnull261230", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run_in_migration_context(connection: Connection, step: Callable[[], None]) -> None:
    with Operations.context(MigrationContext.configure(connection)):
        step()


async def _insert_row(connection: AsyncConnection, ws: Workspace, table: str, timestamps: str) -> uuid.UUID:
    """Insert a minimal row into ``table``; ``timestamps`` is ``"omit"`` or a ``created_at, updated_at`` SQL pair."""
    row_id = uuid.uuid4()
    columns = {
        "activities": "activity_type, label, tax_form",
        "classification_rules": "created_by, match_type, match_pattern, category",
        "tax_profiles": "tax_situations",
        "tax_year_profiles": "tax_year",
    }[table]
    values = {
        "activities": "'rental_property', :label, 'schedule_e'",
        "classification_rules": ":user_id, 'vendor', :label, 'maintenance'",
        "tax_profiles": "'[]'::jsonb",
        "tax_year_profiles": "2025",
    }[table]
    if timestamps != "omit":
        columns += ", created_at, updated_at"
        values += f", {timestamps}"
    await connection.execute(
        text(f"INSERT INTO {table} (id, organization_id, {columns}) VALUES (:id, :org_id, {values})"),
        {
            "id": row_id, "org_id": ws.org_id, "user_id": ws.user_id, "label": f"row-{row_id.hex[:8]}",
            "created": CREATED, "updated": UPDATED,
        },
    )
    return row_id


async def _timestamps(connection: AsyncConnection, table: str, row_id: uuid.UUID) -> tuple[datetime, datetime]:
    row = (await connection.execute(
        text(f"SELECT created_at, updated_at FROM {table} WHERE id = :id"), {"id": row_id},
    )).one()
    return row.created_at, row.updated_at


async def _nullable_columns(connection: AsyncConnection) -> set[tuple[str, str]]:
    rows = await connection.execute(text(
        "SELECT table_name, column_name FROM information_schema.columns "
        "WHERE table_name = ANY(:tables) AND column_name IN ('created_at', 'updated_at') AND is_nullable = 'YES'"
    ), {"tables": list(TABLES)})
    return {(table, column) for table, column in rows.all()}


# (created_at, updated_at) as inserted before the upgrade, and what each should be after it. ORG stands for the
# organization's created_at.
ORG = "org"
CASES = [
    pytest.param("NULL", "NULL", (ORG, ORG), id="both-null-take-the-organization-created-at"),
    pytest.param("NULL", ":updated", (UPDATED, UPDATED), id="created-null-takes-updated"),
    pytest.param(":created", "NULL", (CREATED, CREATED), id="updated-null-takes-created"),
    pytest.param(":created", ":updated", (CREATED, UPDATED), id="both-set-unchanged"),
]


@pytest.mark.asyncio
@pytest.mark.parametrize(("created_sql", "updated_sql", "expected"), CASES)
async def test_the_upgrade_fills_null_timestamps_and_sets_not_null(
    private_database_url: str, created_sql: str, updated_sql: str, expected: tuple[datetime | str, datetime | str],
) -> None:
    migration = _migration()
    async with open_workspace(private_database_url) as ws, ws.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        org_created_at = (await connection.execute(
            text("SELECT created_at FROM organizations WHERE id = :id"), {"id": ws.org_id},
        )).scalar_one()
        rows = {table: await _insert_row(connection, ws, table, f"{created_sql}, {updated_sql}") for table in TABLES}

        await connection.run_sync(_run_in_migration_context, migration.upgrade)

        assert await _nullable_columns(connection) == set()
        want = tuple(org_created_at if value == ORG else value for value in expected)
        for table, row_id in rows.items():
            assert await _timestamps(connection, table, row_id) == want, table
        await db.rollback()


@pytest.mark.asyncio
async def test_an_insert_that_leaves_the_timestamps_out_still_works_after_the_upgrade(private_database_url: str) -> None:
    async with open_workspace(private_database_url) as ws, ws.sessions() as db:
        connection = await db.connection()
        assert await _nullable_columns(connection) == set()
        for table in TABLES:
            row_id = await _insert_row(connection, ws, table, "omit")
            created_at, updated_at = await _timestamps(connection, table, row_id)
            assert created_at is not None and updated_at is not None
        await db.rollback()


@pytest.mark.asyncio
async def test_the_downgrade_makes_the_columns_nullable_again(private_database_url: str) -> None:
    migration = _migration()
    async with open_workspace(private_database_url) as ws, ws.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        assert await _nullable_columns(connection) == {(table, column) for table in TABLES for column in migration.COLUMNS}
        await db.rollback()
