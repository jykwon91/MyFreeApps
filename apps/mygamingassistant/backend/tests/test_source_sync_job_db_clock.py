"""Source sync job liveness is written and judged on the database clock, never a worker's.

A worker whose clock ran fast would stamp ``updated_at`` into the future, so its
dead job never went stale; one running slow would fail a live sync's job.
"""
from __future__ import annotations

import re
import uuid
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta

import pytest
import pytest_asyncio
from sqlalchemy import event, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import STALE_AFTER, STALE_JOB_ERROR
from app.core.sync_counts import SyncCounts
from app.models.game.source import Source
from app.models.game.source_sync_job import SourceSyncJob
from app.repositories.game import source_sync_job_repo

_COUNTS = SyncCounts(video_count=1, chapter_count=1, error_count=0, skipped_count=0, abandoned_count=0)
_APP_CLOCK = re.compile(r"\bnow\(\)|statement_timestamp|transaction_timestamp|current_timestamp", re.I)


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLclock"})
    db.add(src)
    await db.flush()
    return src


async def _db_now(db: AsyncSession) -> datetime:
    return (await db.execute(select(func.clock_timestamp()))).scalar_one()


async def _set_updated_at(db: AsyncSession, job_id: uuid.UUID, age: timedelta) -> None:
    """Age the job on the database's clock."""
    await db.execute(
        update(SourceSyncJob).where(SourceSyncJob.id == job_id).values(updated_at=func.clock_timestamp() - age)
    )


async def _fail_stale(db: AsyncSession, source_id: uuid.UUID) -> int:
    return await source_sync_job_repo.fail_stale(
        db, error_code="stale", error=STALE_JOB_ERROR, source_ids=[source_id]
    )


async def _status(db: AsyncSession, job_id: uuid.UUID) -> str:
    job = await db.get(SourceSyncJob, job_id, populate_existing=True)
    assert job is not None
    return job.status


@pytest.mark.asyncio
async def test_a_job_just_past_the_lease_on_the_database_clock_is_failed(db: AsyncSession, source: Source) -> None:
    job = await source_sync_job_repo.insert_queued(db, source.id)
    assert job is not None
    await _set_updated_at(db, job.id, STALE_AFTER + timedelta(seconds=5))

    assert await _fail_stale(db, source.id) == 1

    assert await _status(db, job.id) == "failed"


@pytest.mark.asyncio
async def test_a_job_just_inside_the_lease_on_the_database_clock_is_kept(db: AsyncSession, source: Source) -> None:
    job = await source_sync_job_repo.insert_queued(db, source.id)
    assert job is not None
    await _set_updated_at(db, job.id, STALE_AFTER - timedelta(seconds=5))

    assert await _fail_stale(db, source.id) == 0

    assert await _status(db, job.id) == "queued"


@pytest.mark.asyncio
async def test_a_failed_stale_job_is_stamped_with_the_database_clock(db: AsyncSession, source: Source) -> None:
    job = await source_sync_job_repo.insert_queued(db, source.id)
    assert job is not None
    await _set_updated_at(db, job.id, STALE_AFTER + timedelta(minutes=1))
    before = await _db_now(db)

    await _fail_stale(db, source.id)

    failed = await db.get(SourceSyncJob, job.id, populate_existing=True)
    assert failed is not None and failed.finished_at is not None
    assert before <= failed.finished_at <= await _db_now(db)


def _flatten(params: object) -> Iterator[object]:
    if isinstance(params, dict):
        params = list(params.values())
    for value in params if isinstance(params, (list, tuple)) else [params]:
        if isinstance(value, (list, tuple, dict)):
            yield from _flatten(value)
        else:
            yield value


@pytest.mark.asyncio
async def test_no_worker_time_reaches_a_sync_job_statement(db: AsyncSession, source: Source) -> None:
    """Every write and the staleness check read ``clock_timestamp()``; no datetime is a bound parameter."""
    statements: list[tuple[str, object]] = []

    def _capture(conn, cursor, statement, parameters, context, executemany) -> None:
        if "source_sync_job" in statement:
            statements.append((statement, parameters))

    steps: list[Callable[[], object]] = [
        lambda: source_sync_job_repo.mark_running(db, queued_id),
        lambda: source_sync_job_repo.touch(db, queued_id),
        lambda: source_sync_job_repo.record_progress(db, queued_id, counts=_COUNTS),
        lambda: source_sync_job_repo.finish(
            db, queued_id, status="succeeded", error_code=None, error=None, counts=_COUNTS
        ),
        lambda: _fail_stale(db, source.id),
    ]
    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", _capture)
    try:
        queued = await source_sync_job_repo.insert_queued(db, source.id)
        assert queued is not None
        queued_id = queued.id
        for step in steps:
            await step()
        second = await source_sync_job_repo.insert_queued(db, source.id)
        assert second is not None
        await source_sync_job_repo.cancel_active(
            db, second.id, source.id, error_code="cancelled", error="stopped"
        )
    finally:
        event.remove(engine, "before_cursor_execute", _capture)

    writes = [(sql, params) for sql, params in statements if re.match(r"\s*(INSERT|UPDATE)", sql)]
    assert len(writes) == 8, [sql for sql, _ in writes]
    for sql, params in writes:
        assert "clock_timestamp()" in sql, sql
        assert not _APP_CLOCK.search(sql), sql
        assert not [v for v in _flatten(params) if isinstance(v, datetime)], (sql, params)


@pytest.mark.asyncio
async def test_an_orm_flush_stamps_created_and_updated_at_from_the_database_clock(
    db: AsyncSession, source: Source
) -> None:
    """The model's own defaults can't restamp a row with a worker's clock, on insert or on update."""
    statements: list[tuple[str, object]] = []

    def _capture(conn, cursor, statement, parameters, context, executemany) -> None:
        statements.append((statement, parameters))

    engine = db.get_bind()
    event.listen(engine, "before_cursor_execute", _capture)
    try:
        job = SourceSyncJob(source_id=source.id, status="queued")
        db.add(job)
        await db.flush()
        job.video_count = 3
        await db.flush()
    finally:
        event.remove(engine, "before_cursor_execute", _capture)

    writes = [(sql, params) for sql, params in statements if re.match(r"\s*(INSERT|UPDATE)", sql)]
    assert len(writes) == 2, [sql for sql, _ in writes]
    for sql, params in writes:
        assert "clock_timestamp()" in sql, sql
        assert not _APP_CLOCK.search(sql), sql
        assert not [v for v in _flatten(params) if isinstance(v, datetime)], (sql, params)
