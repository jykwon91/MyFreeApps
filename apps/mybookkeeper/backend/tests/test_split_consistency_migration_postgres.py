"""The ``splitconsist261201`` migration's upgrade and downgrade, on a database of their own.

The downgrade drops the triggers on ``transaction_property_splits`` and
``transactions`` (``ACCESS EXCLUSIVE`` on each, until the test rolls back), and
the upgrade locks both tables against writes. On the shared
``MBK_TEST_POSTGRES_URL`` database another xdist worker's delete, holding
``transactions`` and reaching for the shares, deadlocks with that. So these
tests run in a private database migrated to head (``private_postgres_database``).
Needs ``MBK_TEST_POSTGRES_URL`` and a role with ``CREATEDB``; skipped without the URL.
"""
import importlib.util
from collections.abc import AsyncIterator, Callable, Iterator
from pathlib import Path
from types import ModuleType

import pytest
import pytest_asyncio
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.models.transactions.transaction import Transaction
from tests.private_postgres_database import migrated_private_database
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    an_even_split,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres

MIGRATION_FILE = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions"
    / "splitconsist261201_split_transactions_stay_consistent.py"
)


@pytest.fixture(scope="module")
def private_database_url() -> Iterator[str]:
    with migrated_private_database(POSTGRES_URL or "") as url:
        yield url


@pytest_asyncio.fixture()
async def private_workspace(private_database_url: str) -> AsyncIterator[Workspace]:
    async with open_workspace(private_database_url) as ws:
        yield ws


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("splitconsist261201", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run_in_migration_context(connection: Connection, step: Callable[[], None]) -> None:
    with Operations.context(MigrationContext.configure(connection)):
        step()


async def _trigger_names(db: AsyncSession) -> list[str]:
    rows = await db.execute(text("SELECT tgname FROM pg_trigger WHERE tgname LIKE 'trg_txn_split%' ORDER BY tgname"))
    return [name for (name,) in rows.all()]


async def _function_count(db: AsyncSession) -> int:
    return (await db.execute(
        text("SELECT count(*) FROM pg_proc WHERE proname = 'check_split_transaction_consistent'")
    )).scalar_one()


@pytest.mark.asyncio
async def test_the_migration_never_waits_for_a_writer_of_the_shared_database(private_workspace: Workspace) -> None:
    migration = _migration()
    shared = create_async_engine(POSTGRES_URL or "")
    try:
        async with shared.connect() as writer, private_workspace.sessions() as db:
            # Another worker deleting its workspace: the delete holds transactions and is about to
            # reach the shares. Run on the shared database, the downgrade would take the shares
            # and then queue behind this (its lock_timeout fails it after 5s; a real delete deadlocks).
            await writer.execute(text("LOCK TABLE transactions IN ROW EXCLUSIVE MODE"))
            connection = await db.connection()
            await connection.run_sync(_run_in_migration_context, migration.downgrade)
            assert await _trigger_names(db) == []
            await db.rollback()
            await writer.rollback()
    finally:
        await shared.dispose()


@pytest.mark.asyncio
async def test_the_upgrade_refuses_when_a_split_row_already_breaks_the_rule(private_workspace: Workspace) -> None:
    migration = _migration()
    bad = a_transaction(private_workspace, property_id=private_workspace.old_house)
    bad.property_splits = an_even_split(private_workspace)
    async with private_workspace.sessions() as db:
        connection = await db.connection()
        # DDL is transactional on Postgres: take the triggers away, add the
        # bad row, then try the upgrade, and roll all of it back.
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        db.add(bad)
        await db.flush()
        with pytest.raises(RuntimeError, match=rf"1 live split transaction\(s\) already break.*{bad.id}"):
            await connection.run_sync(_run_in_migration_context, migration.upgrade)
        await db.rollback()


@pytest.mark.asyncio
async def test_the_upgrade_names_at_most_twenty_of_the_rows_that_break_the_rule(
    private_workspace: Workspace,
) -> None:
    migration = _migration()
    broken: list[Transaction] = []
    for _ in range(22):
        txn = a_transaction(private_workspace, property_id=private_workspace.old_house)
        txn.property_splits = an_even_split(private_workspace)
        broken.append(txn)
    async with private_workspace.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        db.add_all(broken)
        await db.flush()
        with pytest.raises(RuntimeError, match=r"22 live split transaction\(s\) already break") as refused:
            await connection.run_sync(_run_in_migration_context, migration.upgrade)
        named = str(refused.value).split("them: ", 1)[1].split(", ")
        assert len(named) == 20
        assert set(named) <= {str(txn.id) for txn in broken}
        await db.rollback()


@pytest.mark.asyncio
async def test_a_downgrade_then_an_upgrade_restores_both_triggers_and_the_function(
    private_workspace: Workspace,
) -> None:
    migration = _migration()
    async with private_workspace.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        assert await _trigger_names(db) == []
        assert await _function_count(db) == 0
        await connection.run_sync(_run_in_migration_context, migration.upgrade)
        assert await _trigger_names(db) == ["trg_txn_split_consistent", "trg_txn_split_shares_consistent"]
        assert await _function_count(db) == 1
        await db.rollback()
