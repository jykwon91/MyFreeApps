"""What a bulk ``update(Model)`` leaves of the objects an async session holds.

By default SQLAlchemy applies the statement's WHERE clause to them in Python,
where it can. Since 2.0.59, an object is expired whole if that reads a column
it hasn't loaded (left out by ``load_only`` or ``deferred``, or expired because
the database computes it), and reading its columns then raises
``MissingGreenlet``. ``synchronize_session="fetch"`` asks the database which
rows matched instead, and so does loading the column first.
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import datetime, timedelta

import pytest
import pytest_asyncio
from sqlalchemy import inspect, select, update
from sqlalchemy.exc import MissingGreenlet
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import load_only

from tests.probe_base import ProbeBase
from tests.probe_job import ProbeJob


@pytest_asyncio.fixture()
async def jobs() -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    """Sessions configured as the shared factory's, on a database holding one job."""
    engine = create_async_engine("sqlite+aiosqlite://")
    try:
        async with engine.begin() as connection:
            await connection.run_sync(ProbeBase.metadata.create_all)
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        async with sessions.begin() as db:
            db.add(ProbeJob())
        yield sessions
    finally:
        await engine.dispose()


async def test_an_object_this_session_wrote_stays_readable(
    jobs: async_sessionmaker[AsyncSession],
) -> None:
    """After a flush, a column never set reads as None without a load, and one
    ``onupdate`` fills in Python is loaded, so criteria on them can be applied."""
    async with jobs() as db:
        job = ProbeJob()
        db.add(job)
        await db.flush()
        job.attempts = 1
        await db.flush()

        await db.execute(
            update(ProbeJob)
            .where(
                ProbeJob.id == job.id,
                ProbeJob.cancelled_at.is_(None),
                ProbeJob.updated_at < datetime.now() + timedelta(days=1),
            )
            .values(status="failed")
        )

        assert (job.status, job.attempts) == ("failed", 1)


@pytest.mark.parametrize(
    ("strategy", "expired"),
    [pytest.param("auto", True, id="default"), pytest.param("fetch", False, id="fetch")],
)
async def test_criteria_on_a_column_not_loaded(
    jobs: async_sessionmaker[AsyncSession], strategy: str, expired: bool
) -> None:
    async with jobs() as db:
        job = (
            await db.execute(select(ProbeJob).options(load_only(ProbeJob.attempts)))
        ).scalar_one()

        await db.execute(
            update(ProbeJob)
            .where(ProbeJob.status == "running")
            .values(attempts=2)
            .execution_options(synchronize_session=strategy)
        )

        assert inspect(job).expired is expired
        if expired:
            with pytest.raises(MissingGreenlet):
                _ = job.attempts
        else:
            assert job.attempts == 2
