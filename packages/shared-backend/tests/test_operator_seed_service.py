"""The once-per-deployment operator seed on a real Postgres. Each test gets its own schema, dropped when it ends.

Each app also runs the seed through its real lifespan and account-deletion route; this pins the shared
decision table, the lock (concurrent seeds on separate connections) and the logs.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass

import pytest
import pytest_asyncio
from sqlalchemy import Column, MetaData, String, Table, func, insert, select, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome
from platform_shared.db.advisory_lock import is_scope_locked, lock_int
from platform_shared.db.models.operator_seed import OperatorSeed
from platform_shared.repositories import operator_seed_repo
from platform_shared.services import operator_seed_service
from tests.postgres_test_url import postgres_test_url

_EMAIL = "owner@example.com"
_NAMESPACE = operator_seed_repo.lock_namespace("seedtest")

# A stand-in for an app's user table: the seed only finds and creates through the app's callables.
_accounts = Table(
    "accounts", MetaData(),
    Column("id", UUID(as_uuid=True), primary_key=True),
    Column("email", String(320), nullable=False, unique=True),
)

UnitOfWork = Callable[[], AbstractAsyncContextManager[AsyncSession]]


@dataclass(frozen=True)
class _Account:
    id: uuid.UUID


@pytest_asyncio.fixture()
async def engine() -> AsyncIterator[AsyncEngine]:
    url = postgres_test_url()
    schema = f"operator_seed_{uuid.uuid4().hex[:12]}"
    admin = create_async_engine(url)
    async with admin.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    built = create_async_engine(url, connect_args={"server_settings": {"search_path": schema}})
    try:
        async with built.begin() as conn:
            await conn.run_sync(OperatorSeed.__table__.create)
            await conn.run_sync(_accounts.create)
        yield built
    finally:
        await built.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


@pytest.fixture()
def unit_of_work(engine: AsyncEngine) -> UnitOfWork:
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with sessions() as session:
            yield session
            await session.commit()

    return _unit_of_work


async def _find(db: AsyncSession) -> _Account | None:
    found = (await db.execute(select(_accounts.c.id).where(_accounts.c.email == _EMAIL))).scalar_one_or_none()
    return None if found is None else _Account(found)


async def _create(db: AsyncSession) -> _Account:
    account = _Account(uuid.uuid4())
    await db.execute(insert(_accounts).values(id=account.id, email=_EMAIL))
    return account


async def _seed(unit_of_work: UnitOfWork, *, force: bool = False) -> OperatorSeedOutcome:
    async with unit_of_work() as db:
        return await operator_seed_service.seed_operator_once(
            db, lock_namespace=_NAMESPACE, find_operator=_find, create_operator=_create, force=force,
        )


async def _count(unit_of_work: UnitOfWork, table: Table) -> int:
    async with unit_of_work() as db:
        return (await db.execute(select(func.count()).select_from(table))).scalar_one()


async def _delete_account(unit_of_work: UnitOfWork) -> None:
    async with unit_of_work() as db:
        await db.execute(_accounts.delete())


async def test_a_fresh_deployment_creates_the_operator_and_records_the_seed(unit_of_work: UnitOfWork) -> None:
    assert await _seed(unit_of_work) is OperatorSeedOutcome.CREATED
    assert await _count(unit_of_work, _accounts) == 1
    assert await _count(unit_of_work, OperatorSeed.__table__) == 1


async def test_a_seeded_deployment_never_recreates_a_deleted_operator(unit_of_work: UnitOfWork) -> None:
    await _seed(unit_of_work)
    await _delete_account(unit_of_work)

    assert await _seed(unit_of_work) is OperatorSeedOutcome.ALREADY_SEEDED
    assert await _count(unit_of_work, _accounts) == 0


async def test_an_upgrading_deployment_records_the_seed_and_keeps_its_operator(unit_of_work: UnitOfWork) -> None:
    async with unit_of_work() as db:
        kept = await _create(db)

    assert await _seed(unit_of_work) is OperatorSeedOutcome.ADOPTED_EXISTING
    async with unit_of_work() as db:
        assert await _find(db) == kept
    assert await _count(unit_of_work, OperatorSeed.__table__) == 1


async def test_force_recreates_a_deleted_operator_and_keeps_one_marker(unit_of_work: UnitOfWork) -> None:
    await _seed(unit_of_work)
    await _delete_account(unit_of_work)

    assert await _seed(unit_of_work, force=True) is OperatorSeedOutcome.CREATED
    assert await _count(unit_of_work, _accounts) == 1
    assert await _count(unit_of_work, OperatorSeed.__table__) == 1


async def test_force_refuses_when_the_email_has_an_account(unit_of_work: UnitOfWork) -> None:
    await _seed(unit_of_work)

    assert await _seed(unit_of_work, force=True) is OperatorSeedOutcome.EMAIL_TAKEN
    assert await _count(unit_of_work, _accounts) == 1


async def test_workers_seeding_at_once_create_one_operator_and_one_marker(unit_of_work: UnitOfWork) -> None:
    outcomes = await asyncio.gather(*(_seed(unit_of_work) for _ in range(3)))

    assert sorted(outcomes) == sorted(
        [OperatorSeedOutcome.CREATED, OperatorSeedOutcome.ALREADY_SEEDED, OperatorSeedOutcome.ALREADY_SEEDED]
    )
    assert await _count(unit_of_work, _accounts) == 1
    assert await _count(unit_of_work, OperatorSeed.__table__) == 1


async def test_workers_seeding_at_once_beside_an_existing_operator_record_one_marker(unit_of_work: UnitOfWork) -> None:
    async with unit_of_work() as db:
        await _create(db)

    outcomes = await asyncio.gather(*(_seed(unit_of_work) for _ in range(3)))

    assert sorted(outcomes) == sorted(
        [OperatorSeedOutcome.ADOPTED_EXISTING, OperatorSeedOutcome.ALREADY_SEEDED, OperatorSeedOutcome.ALREADY_SEEDED]
    )
    assert await _count(unit_of_work, OperatorSeed.__table__) == 1


async def test_the_seed_lock_is_held_while_it_looks_for_and_creates_the_operator(unit_of_work: UnitOfWork) -> None:
    # Deterministic beside the gather tests above, whose interleaving is up to the scheduler.
    held: list[bool] = []

    async def _seen_from_another_connection() -> None:
        async with unit_of_work() as other:
            held.append(await is_scope_locked(other, _NAMESPACE, operator_seed_repo.LOCK_KEY))

    async def find(db: AsyncSession) -> _Account | None:
        await _seen_from_another_connection()
        return await _find(db)

    async def create(db: AsyncSession) -> _Account:
        await _seen_from_another_connection()
        return await _create(db)

    async with unit_of_work() as db:
        await operator_seed_service.seed_operator_once(
            db, lock_namespace=_NAMESPACE, find_operator=find, create_operator=create,
        )

    assert held == [True, True]
    await _seen_from_another_connection()
    assert held[-1] is False


async def test_the_seed_logs_the_user_id_never_the_email(
    unit_of_work: UnitOfWork, caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.INFO, logger=operator_seed_service.__name__):
        await _seed(unit_of_work)
        await _delete_account(unit_of_work)
        async with unit_of_work() as db:
            existing = await _create(db)
        await _seed(unit_of_work, force=True)

    assert _EMAIL not in caplog.text
    assert f"user_id={existing.id}" in caplog.text


def test_the_lock_namespace_is_the_crc_of_the_app_key() -> None:
    # A deployed contract: MyQuickList shipped lock_int(b"mql.operator_seed") before it was shared.
    assert operator_seed_repo.lock_namespace("mql") == lock_int(b"mql.operator_seed")
    assert operator_seed_repo.lock_namespace("mpt") != operator_seed_repo.lock_namespace("mga")
