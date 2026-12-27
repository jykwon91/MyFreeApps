"""Pruning ``daily_usage_counters`` on a real Postgres. Each test gets its own schema, dropped when it ends."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date, timedelta

import pytest
import pytest_asyncio
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from platform_shared.core.daily_usage_constants import DAILY_USAGE_RETENTION_DAYS
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import try_consume_daily_quota
from platform_shared.services import daily_usage_prune_service
from tests.postgres_test_url import postgres_test_url

_TODAY = date(2026, 12, 27)


@pytest_asyncio.fixture()
async def engine() -> AsyncIterator[AsyncEngine]:
    url = postgres_test_url()
    schema = f"daily_usage_{uuid.uuid4().hex[:12]}"
    admin = create_async_engine(url)
    async with admin.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    built = create_async_engine(url, connect_args={"server_settings": {"search_path": schema}})
    try:
        async with built.begin() as conn:
            await conn.run_sync(DailyUsageCounter.__table__.create)
        yield built
    finally:
        await built.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


def _unit_of_work(engine: AsyncEngine):
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def unit_of_work() -> AsyncIterator[AsyncSession]:
        async with sessions() as session:
            yield session
            await session.commit()

    return unit_of_work


async def _seed(engine: AsyncEngine, *rows: tuple[str, date]) -> None:
    async with _unit_of_work(engine)() as db:
        for bucket, day in rows:
            await try_consume_daily_quota(db, bucket=bucket, cap=10, today=day)


async def _remaining(engine: AsyncEngine) -> set[tuple[str, date]]:
    async with _unit_of_work(engine)() as db:
        rows = await db.execute(select(DailyUsageCounter.bucket, DailyUsageCounter.day))
        return {(bucket, day) for bucket, day in rows}


async def test_deletes_only_days_before_the_retention_window(engine: AsyncEngine) -> None:
    edge = _TODAY - timedelta(days=DAILY_USAGE_RETENTION_DAYS)
    expired = edge - timedelta(days=1)
    kept = {
        ("a", edge), ("a", _TODAY - timedelta(days=1)), ("a", _TODAY), ("b", _TODAY),
        ("app:user:1", _TODAY - timedelta(days=1)),
    }
    await _seed(engine, ("a", expired), ("b", expired - timedelta(days=300)), ("app:user:1", expired), *kept)

    deleted = await daily_usage_prune_service.prune_expired_daily_usage(
        unit_of_work_factory=_unit_of_work(engine), today=_TODAY,
    )

    assert deleted == 3
    assert await _remaining(engine) == kept


async def test_an_empty_table_prunes_nothing(engine: AsyncEngine) -> None:
    assert await daily_usage_prune_service.prune_expired_daily_usage(
        unit_of_work_factory=_unit_of_work(engine), today=_TODAY,
    ) == 0


async def test_the_startup_hook_prunes_against_the_real_clock(engine: AsyncEngine) -> None:
    today = date.today()
    await _seed(engine, ("a", today - timedelta(days=DAILY_USAGE_RETENTION_DAYS + 5)), ("a", today))

    await daily_usage_prune_service.build_daily_usage_prune_hook(unit_of_work_factory=_unit_of_work(engine))()

    assert await _remaining(engine) == {("a", today)}
