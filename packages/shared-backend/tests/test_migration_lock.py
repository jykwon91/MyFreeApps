"""``run_migrations_locked`` against a real Postgres: a failed migration reports its own error.

Before the rollback, the unlock in the ``finally`` ran inside the failed migration's aborted
transaction and raised ``InFailedSQLTransactionError``, hiding the real cause.
"""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from platform_shared.db.migration_lock import run_migrations_locked
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine
from sqlalchemy.pool import NullPool

from tests.postgres_test_url import postgres_test_url

LOCK_ID = 424242


class _MigrationFailed(Exception):
    pass


@pytest_asyncio.fixture
async def engine() -> AsyncIterator[AsyncEngine]:
    eng = create_async_engine(postgres_test_url(), poolclass=NullPool)
    yield eng
    await eng.dispose()


async def _lock_held_by_anyone(engine: AsyncEngine) -> bool:
    async with engine.connect() as observer:
        result = await observer.execute(
            text(
                "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' AND granted "
                "AND objid = :lock_id AND objsubid = 1)"
            ),
            {"lock_id": LOCK_ID},
        )
        return bool(result.scalar_one())


def _fail_in_sql(connection: Connection) -> None:
    def run() -> None:
        connection.execute(text("SELECT 1/0"))

    run_migrations_locked(connection, LOCK_ID, run)


def _fail_in_python(connection: Connection) -> None:
    def run() -> None:
        connection.execute(text("SELECT 1"))
        raise _MigrationFailed("boom")

    run_migrations_locked(connection, LOCK_ID, run)


def _succeed(connection: Connection) -> None:
    run_migrations_locked(connection, LOCK_ID, lambda: connection.execute(text("SELECT 1")))


async def test_failing_sql_surfaces_its_own_error_and_frees_the_lock(engine: AsyncEngine) -> None:
    async with engine.connect() as connection:
        with pytest.raises(DBAPIError) as raised:
            await connection.run_sync(_fail_in_sql)
        assert "division by zero" in str(raised.value)
        assert "current transaction is aborted" not in str(raised.value)
        assert not await _lock_held_by_anyone(engine)


async def test_failing_python_surfaces_its_own_error_and_frees_the_lock(engine: AsyncEngine) -> None:
    async with engine.connect() as connection:
        with pytest.raises(_MigrationFailed):
            await connection.run_sync(_fail_in_python)
        assert not await _lock_held_by_anyone(engine)


async def test_success_frees_the_lock_and_keeps_the_work(engine: AsyncEngine) -> None:
    async with engine.connect() as connection:
        await connection.run_sync(_succeed)
        await connection.commit()
        assert not await _lock_held_by_anyone(engine)


async def test_lock_is_held_while_the_migration_runs(engine: AsyncEngine) -> None:
    held_during: list[bool] = []

    async with engine.connect() as connection:
        def run_and_look(sync_connection: Connection) -> None:
            def run() -> None:
                held_during.append(
                    bool(
                        sync_connection.execute(
                            text(
                                "SELECT EXISTS (SELECT 1 FROM pg_locks WHERE locktype = 'advisory' "
                                "AND granted AND objid = :lock_id AND objsubid = 1 AND pid = pg_backend_pid())"
                            ),
                            {"lock_id": LOCK_ID},
                        ).scalar_one()
                    )
                )

            run_migrations_locked(sync_connection, LOCK_ID, run)

        await connection.run_sync(run_and_look)
        assert held_during == [True]


async def test_the_work_is_committed_before_the_lock_is_released(engine: AsyncEngine) -> None:
    table = f"migration_lock_probe_{uuid.uuid4().hex}"

    def migrate(connection: Connection) -> None:
        run_migrations_locked(
            connection, LOCK_ID, lambda: connection.execute(text(f"CREATE TABLE {table} (id int)")),
        )

    async with engine.connect() as first, engine.connect() as second:
        try:
            await first.run_sync(migrate)
            # The lock is free; a second deploy taking it now must already see the first one's work.
            took = (await second.execute(text("SELECT pg_try_advisory_lock(:lock_id)"), {"lock_id": LOCK_ID})).scalar_one()
            assert took
            visible = (await second.execute(text("SELECT to_regclass(:name) IS NOT NULL"), {"name": table})).scalar_one()
            assert visible
        finally:
            await first.rollback()
            await second.execute(text("SELECT pg_advisory_unlock(:lock_id)"), {"lock_id": LOCK_ID})
            await second.execute(text(f"DROP TABLE IF EXISTS {table}"))
            await second.commit()
