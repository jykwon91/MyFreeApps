"""Retention of finished source sync jobs: old ones go, each source keeps its newest, active ones stay."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import (
    ERROR_CODE_UNEXPECTED,
    JOB_RETENTION,
    STATUS_FAILED,
    STATUS_RUNNING,
    STATUS_SUCCEEDED,
)
from app.models.game.source import Source
from app.models.game.source_sync_job import SourceSyncJob
from app.services.game import source_sync_job_service

_NOW = datetime(2026, 6, 1, tzinfo=timezone.utc)
_OLD = _NOW - JOB_RETENTION - timedelta(days=1)
_RECENT = _NOW - JOB_RETENTION + timedelta(days=1)


@pytest_asyncio.fixture
async def sources(db: AsyncSession) -> tuple[Source, Source]:
    made = tuple(
        Source(kind="youtube_playlist", config_json={"url": f"https://www.youtube.com/playlist?list=PLpurge{n}"})
        for n in range(2)
    )
    db.add_all(made)
    await db.flush()
    return made


async def _job(db: AsyncSession, source: Source, *, status: str, ended: datetime | None, created: datetime) -> uuid.UUID:
    failed = status == STATUS_FAILED
    job = SourceSyncJob(
        source_id=source.id,
        status=status,
        started_at=None if failed else created,
        finished_at=ended,
        error="boom" if failed else None,
        error_code=ERROR_CODE_UNEXPECTED if failed else None,
        created_at=created,
        updated_at=created,
    )
    db.add(job)
    await db.flush()
    return job.id


async def _remaining(db: AsyncSession, source: Source) -> set[uuid.UUID]:
    rows = await db.execute(select(SourceSyncJob.id).where(SourceSyncJob.source_id == source.id))
    return set(rows.scalars().all())


@pytest.mark.asyncio
async def test_old_finished_jobs_go_but_each_source_keeps_its_newest(
    bound_unit_of_work: AsyncSession, sources: tuple[Source, Source]
) -> None:
    db = bound_unit_of_work
    busy, quiet = sources
    old_a = await _job(db, busy, status=STATUS_SUCCEEDED, ended=_OLD, created=_OLD - timedelta(days=2))
    old_b = await _job(db, busy, status=STATUS_FAILED, ended=_OLD, created=_OLD - timedelta(days=1))
    recent = await _job(db, busy, status=STATUS_SUCCEEDED, ended=_RECENT, created=_RECENT)
    only_old = await _job(db, quiet, status=STATUS_SUCCEEDED, ended=_OLD, created=_OLD - timedelta(days=5))

    deleted = await source_sync_job_service.purge_old(now=_NOW)

    assert deleted == 2
    assert await _remaining(db, busy) == {recent}
    assert await _remaining(db, quiet) == {only_old}
    assert {old_a, old_b}.isdisjoint(await _remaining(db, busy))


@pytest.mark.asyncio
async def test_an_old_job_that_is_still_active_is_not_purged(
    bound_unit_of_work: AsyncSession, sources: tuple[Source, Source]
) -> None:
    db = bound_unit_of_work
    source, _ = sources
    stuck = await _job(db, source, status=STATUS_RUNNING, ended=None, created=_OLD - timedelta(days=1))
    newest = await _job(db, source, status=STATUS_SUCCEEDED, ended=_RECENT, created=_RECENT)

    assert await source_sync_job_service.purge_old(now=_NOW) == 0
    assert await _remaining(db, source) == {stuck, newest}


@pytest.mark.asyncio
async def test_the_cutoff_is_exact_and_only_a_job_older_than_it_that_is_not_the_newest_goes(
    bound_unit_of_work: AsyncSession, sources: tuple[Source, Source]
) -> None:
    db = bound_unit_of_work
    source, _ = sources
    at_cutoff = await _job(db, source, status=STATUS_SUCCEEDED, ended=_NOW - JOB_RETENTION, created=_NOW - JOB_RETENTION)
    recent = await _job(db, source, status=STATUS_FAILED, ended=_RECENT, created=_RECENT)
    newest = await _job(db, source, status=STATUS_SUCCEEDED, ended=_NOW, created=_NOW)

    assert await source_sync_job_service.purge_old(now=_NOW) == 0
    assert await _remaining(db, source) == {at_cutoff, recent, newest}

    older = await _job(
        db, source, status=STATUS_SUCCEEDED, ended=_OLD, created=_OLD - timedelta(days=1)
    )
    assert await source_sync_job_service.purge_old(now=_NOW) == 1
    assert older not in await _remaining(db, source)
