"""Source sync jobs (``source_sync_job_service`` + ``source_sync_job_repo``, migration 0070).

- start queues one job; asking again while it is active returns the same job
- run moves queued → running → succeeded/failed, committing progress on the way
- a sync that stops early, or raises, ends failed with a short reason (no traceback)
- an active job untouched for STALE_AFTER is marked failed on the next start or read
- the partial unique index allows one active job per source, any number of finished ones
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import get_args

import pytest
import pytest_asyncio
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import (
    CANCELLED_ERROR,
    ERROR_MAX_LENGTH,
    OPERATOR_CANCELLED_ERROR,
    SOURCE_SYNC_ERROR_CODES,
    SOURCE_SYNC_JOB_STATUSES,
    STALE_AFTER,
    STALE_JOB_ERROR,
)
from app.models.game.source import Source
from app.models.game.source_sync_job import SourceSyncJob
from app.repositories.game import source_sync_job_repo
from app.schemas.game.source_sync_error_code import SourceSyncErrorCode
from app.schemas.game.source_sync_job_status import SourceSyncJobStatus
from app.core.sync_counts import SyncCounts
from app.services.game import source_sync_job_service
from app.services.game.source_sync_job_mapper import source_sync_job_to_read
from app.services.game.sync_progress_clock import ProgressClock
from app.services.ingestion.sync_stats import SyncStats


@pytest_asyncio.fixture
async def source(db: AsyncSession) -> Source:
    src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLjobs"})
    db.add(src)
    await db.flush()
    return src


@pytest.fixture
def orchestrator_session(monkeypatch: pytest.MonkeyPatch, bound_unit_of_work: AsyncSession) -> AsyncSession:
    """The sync's own session is the test session too (the real one is a new connection)."""

    @asynccontextmanager
    async def _session():
        yield bound_unit_of_work

    monkeypatch.setattr(source_sync_job_service, "AsyncSessionLocal", _session)
    return bound_unit_of_work


async def _reload(db: AsyncSession, job_id: uuid.UUID) -> SourceSyncJob:
    job = await db.get(SourceSyncJob, job_id, populate_existing=True)
    assert job is not None
    return job


async def _age(db: AsyncSession, job_id: uuid.UUID, by: timedelta) -> None:
    await db.execute(
        update(SourceSyncJob)
        .where(SourceSyncJob.id == job_id)
        .values(updated_at=datetime.now(timezone.utc) - by)
    )


def test_status_type_matches_the_constants() -> None:
    assert get_args(SourceSyncJobStatus) == SOURCE_SYNC_JOB_STATUSES


def test_error_code_type_matches_the_constants() -> None:
    assert get_args(SourceSyncErrorCode) == SOURCE_SYNC_ERROR_CODES


@pytest.mark.asyncio
async def test_start_queues_one_job_and_a_second_start_returns_it(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    first = await source_sync_job_service.start(source.id)
    second = await source_sync_job_service.start(source.id)

    assert first is not None and first.created
    assert first.job.status == "queued" and first.job.started_at is None
    assert second is not None and not second.created
    assert second.job.id == first.job.id


@pytest.mark.asyncio
async def test_start_for_a_missing_or_deleted_source_is_none(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    assert await source_sync_job_service.start(uuid.uuid4()) is None
    source.deleted_at = datetime.now(timezone.utc)
    await bound_unit_of_work.flush()
    assert await source_sync_job_service.start(source.id) is None


@pytest.mark.asyncio
async def test_run_records_progress_then_success(
    orchestrator_session: AsyncSession,
    source: Source,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    db = orchestrator_session
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    seen_while_running: list[tuple[str, int, int]] = []

    async def _sync(source_id, sync_db, *, on_progress):
        stats = SyncStats(source_id=source_id, chapter_count=2, abandoned_count=1)
        await on_progress(stats)
        job = await _reload(db, started.job.id)
        seen_while_running.append((job.status, job.chapter_count, job.abandoned_count))
        stats.video_count, stats.chapter_count, stats.error_count, stats.abandoned_count = 1, 3, 1, 2
        return stats

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    with caplog.at_level(logging.INFO, logger=source_sync_job_service.logger.name):
        assert await source_sync_job_service.run(started.job.id, source.id) == "succeeded"

    assert any("errors=1 skipped=0 abandoned=2" in record.getMessage() for record in caplog.records)
    assert seen_while_running == [("running", 2, 1)]
    job = await _reload(db, started.job.id)
    assert job.status == "succeeded" and job.error is None
    assert (job.video_count, job.chapter_count, job.error_count, job.abandoned_count) == (1, 3, 1, 2)
    assert source_sync_job_to_read(job).stats.abandoned_count == 2
    assert job.started_at is not None and job.finished_at is not None
    assert job.started_at <= job.finished_at
    # Finished: the next start queues a new job.
    again = await source_sync_job_service.start(source.id)
    assert again is not None and again.created and again.job.id != job.id


@pytest.mark.asyncio
async def test_run_records_an_early_stop_as_failed_with_its_reason(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    reason = "Could not list the source's videos (DownloadError)."

    async def _sync(source_id, sync_db, *, on_progress):
        return SyncStats(source_id=source_id, error_count=1, failure_code="list_failed", failure_reason=reason)

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    assert await source_sync_job_service.run(started.job.id, source.id) == "failed"
    job = await _reload(orchestrator_session, started.job.id)
    assert job.status == "failed" and job.error == reason and job.error_count == 1
    assert job.error_code == "list_failed"


@pytest.mark.asyncio
async def test_a_long_reason_is_cut_to_the_column(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None

    async def _sync(source_id, sync_db, *, on_progress):
        return SyncStats(source_id=source_id, failure_code="scope_invalid", failure_reason="x" * 1000)

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    await source_sync_job_service.run(started.job.id, source.id)
    job = await _reload(orchestrator_session, started.job.id)
    assert job.error is not None and len(job.error) == ERROR_MAX_LENGTH and job.error.endswith("…")


@pytest.mark.asyncio
async def test_a_sync_that_raises_ends_failed_keeping_its_progress(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None

    async def _sync(source_id, sync_db, *, on_progress):
        await on_progress(SyncStats(source_id=source_id, video_count=2, chapter_count=5))
        raise RuntimeError("connection reset by peer at /internal/path")

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    assert await source_sync_job_service.run(started.job.id, source.id) == "failed"
    job = await _reload(orchestrator_session, started.job.id)
    assert job.status == "failed"
    assert job.error == "The sync stopped on an unexpected error (RuntimeError)."
    assert job.error_code == "unexpected"
    assert (job.video_count, job.chapter_count) == (2, 5)


@pytest.mark.asyncio
async def test_a_stale_running_job_is_failed_and_a_new_one_queued(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    db = bound_unit_of_work
    stuck = await source_sync_job_service.start(source.id)
    assert stuck is not None
    assert await source_sync_job_repo.mark_running(db, stuck.job.id, now=datetime.now(timezone.utc))
    await _age(db, stuck.job.id, STALE_AFTER + timedelta(minutes=1))

    fresh = await source_sync_job_service.start(source.id)

    assert fresh is not None and fresh.created and fresh.job.id != stuck.job.id
    old = await _reload(db, stuck.job.id)
    assert old.status == "failed" and old.error == STALE_JOB_ERROR and old.finished_at is not None
    assert old.error_code == "stale"


@pytest.mark.asyncio
async def test_a_recently_active_job_is_not_stale(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    db = bound_unit_of_work
    running = await source_sync_job_service.start(source.id)
    assert running is not None
    assert await source_sync_job_repo.mark_running(db, running.job.id, now=datetime.now(timezone.utc))
    await _age(db, running.job.id, STALE_AFTER - timedelta(minutes=1))

    again = await source_sync_job_service.start(source.id)
    assert again is not None and not again.created and again.job.id == running.job.id


@pytest.mark.asyncio
async def test_reading_marks_a_stale_job_failed(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    db = bound_unit_of_work
    queued = await source_sync_job_service.start(source.id)
    assert queued is not None
    await _age(db, queued.job.id, STALE_AFTER + timedelta(minutes=1))

    latest = await source_sync_job_service.latest_by_source([source.id])
    assert latest[source.id].id == queued.job.id
    assert latest[source.id].status == "failed"

    job = await source_sync_job_service.get_job(source.id, queued.job.id)
    assert job is not None and job.error == STALE_JOB_ERROR


@pytest.mark.asyncio
async def test_a_job_ended_as_stale_is_not_moved_back(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    """A sync still going after its job was marked failed can't overwrite that."""
    db = bound_unit_of_work
    now = datetime.now(timezone.utc)
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    await source_sync_job_repo.mark_running(db, started.job.id, now=now)
    await _age(db, started.job.id, STALE_AFTER + timedelta(minutes=1))
    await source_sync_job_service.latest_by_source([source.id])

    counts = SyncCounts(video_count=9, chapter_count=9, error_count=0, skipped_count=0, abandoned_count=0)
    assert not await source_sync_job_repo.record_progress(db, started.job.id, now=now, counts=counts)
    assert not await source_sync_job_repo.finish(
        db, started.job.id, status="succeeded", now=now, error_code=None, error=None, counts=counts
    )
    job = await _reload(db, started.job.id)
    assert job.status == "failed" and job.video_count == 0


@pytest.mark.asyncio
async def test_a_sync_whose_job_went_stale_stops_at_its_next_heartbeat(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Marked stale while still alive (a long download), then replaced: the old sync
    stops instead of ingesting beside the new one, and the new job is untouched."""
    db = orchestrator_session
    old = await source_sync_job_service.start(source.id)
    assert old is not None
    after_heartbeat: list[str] = []
    replacement: list[uuid.UUID] = []

    async def _sync(source_id, sync_db, *, on_progress):
        await _age(db, old.job.id, STALE_AFTER + timedelta(minutes=1))
        new = await source_sync_job_service.start(source_id)
        assert new is not None and new.created
        replacement.append(new.job.id)
        await on_progress(SyncStats(source_id=source_id, video_count=1))
        after_heartbeat.append("kept going")
        return SyncStats(source_id=source_id)

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    assert await source_sync_job_service.run(old.job.id, source.id) == "failed"
    assert after_heartbeat == []
    stale = await _reload(db, old.job.id)
    assert stale.status == "failed" and stale.error == STALE_JOB_ERROR and stale.video_count == 0
    fresh = await _reload(db, replacement[0])
    assert fresh.status == "queued"


@pytest.mark.asyncio
async def test_a_running_sync_is_kept_alive_between_progress_points(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A long step (a big download) sends no progress; the heartbeat task still touches the job."""
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    touched = asyncio.Event()

    async def _touch(db, job_id, *, now):
        assert job_id == started.job.id
        touched.set()
        return True

    async def _sync(source_id, sync_db, *, on_progress):
        await touched.wait()  # the "download": no progress until the heartbeat has fired
        return SyncStats(source_id=source_id)

    monkeypatch.setattr(source_sync_job_service, "HEARTBEAT_INTERVAL", timedelta(0))
    monkeypatch.setattr(source_sync_job_service.source_sync_job_repo, "touch", _touch)
    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    assert await source_sync_job_service.run(started.job.id, source.id) == "succeeded"


@pytest.mark.asyncio
async def test_a_cancelled_sync_records_why_and_passes_the_cancel_on(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None

    async def _sync(source_id, sync_db, *, on_progress):
        raise asyncio.CancelledError

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    with pytest.raises(asyncio.CancelledError):
        await source_sync_job_service.run(started.job.id, source.id)
    job = await _reload(orchestrator_session, started.job.id)
    assert job.status == "failed" and job.error == CANCELLED_ERROR and job.error_code == "cancelled"


@pytest.mark.asyncio
async def test_run_skips_a_job_that_is_no_longer_queued(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    await source_sync_job_repo.mark_running(orchestrator_session, started.job.id, now=datetime.now(timezone.utc))

    async def _sync(*args, **kwargs):
        raise AssertionError("must not sync")

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)
    assert await source_sync_job_service.run(started.job.id, source.id) == "failed"


@pytest.mark.asyncio
async def test_get_job_is_scoped_to_its_source(bound_unit_of_work: AsyncSession, source: Source) -> None:
    other = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLother"})
    bound_unit_of_work.add(other)
    await bound_unit_of_work.flush()
    started = await source_sync_job_service.start(source.id)
    assert started is not None

    assert await source_sync_job_service.get_job(other.id, started.job.id) is None
    assert await source_sync_job_service.get_job(source.id, uuid.uuid4()) is None
    assert (await source_sync_job_service.get_job(source.id, started.job.id)) is not None


@pytest.mark.asyncio
async def test_latest_by_source_is_each_sources_newest_job(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    db = bound_unit_of_work
    old_time = datetime.now(timezone.utc) - timedelta(days=1)
    db.add(SourceSyncJob(
        source_id=source.id, status="succeeded", started_at=old_time, finished_at=old_time,
        created_at=old_time, updated_at=old_time,
    ))
    await db.flush()
    newest = await source_sync_job_service.start(source.id)
    assert newest is not None

    latest = await source_sync_job_service.latest_by_source([source.id, uuid.uuid4()])
    assert list(latest) == [source.id]
    assert latest[source.id].id == newest.job.id
    assert await source_sync_job_service.latest_by_source([]) == {}


@pytest.mark.asyncio
async def test_latest_by_source_breaks_a_created_at_tie_by_id(db: AsyncSession, source: Source) -> None:
    at = datetime.now(timezone.utc) - timedelta(hours=1)
    ids = sorted([uuid.uuid4(), uuid.uuid4()])
    for job_id in ids:
        db.add(SourceSyncJob(
            id=job_id, source_id=source.id, status="succeeded", started_at=at, finished_at=at,
            created_at=at, updated_at=at,
        ))
    await db.flush()

    latest = await source_sync_job_repo.latest_by_source(db, [source.id])
    assert latest[source.id].id == ids[-1]


@pytest.mark.asyncio
async def test_the_database_allows_one_active_job_per_source(db: AsyncSession, source: Source) -> None:
    now = datetime.now(timezone.utc)
    for status in ("succeeded", "failed"):
        db.add(SourceSyncJob(
            source_id=source.id, status=status, started_at=now, finished_at=now,
            error="why" if status == "failed" else None,
            error_code="stale" if status == "failed" else None,
        ))
    db.add(SourceSyncJob(source_id=source.id, status="queued"))
    await db.flush()

    nested = await db.begin_nested()
    db.add(SourceSyncJob(source_id=source.id, status="running", started_at=now))
    with pytest.raises(IntegrityError, match="uq_sourcesyncjob_one_active"):
        await db.flush()
    await nested.rollback()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("fields", "constraint"),
    [
        ({"status": "paused", "started_at": datetime.now(timezone.utc)}, "ck_sourcesyncjob_status"),
        ({"status": "failed", "error": "why", "error_code": "stale"}, "ck_sourcesyncjob_finished_at"),
        ({"status": "running"}, "ck_sourcesyncjob_started_at"),
        ({"status": "succeeded", "finished_at": datetime.now(timezone.utc)}, "ck_sourcesyncjob_started_at"),
        ({"status": "queued", "started_at": datetime.now(timezone.utc)}, "ck_sourcesyncjob_started_at"),
        (
            {"status": "succeeded", "started_at": datetime.now(timezone.utc),
             "finished_at": datetime.now(timezone.utc), "error": "x"},
            "ck_sourcesyncjob_error",
        ),
        ({"status": "queued", "video_count": -1}, "ck_sourcesyncjob_counts"),
        ({"status": "queued", "skipped_count": -1}, "ck_sourcesyncjob_counts"),
        ({"status": "queued", "abandoned_count": -1}, "ck_sourcesyncjob_counts"),
        (
            {"status": "failed", "error": "why", "finished_at": datetime.now(timezone.utc)},
            "ck_sourcesyncjob_error_code_set",
        ),
        (
            {"status": "succeeded", "started_at": datetime.now(timezone.utc),
             "finished_at": datetime.now(timezone.utc), "error_code": "stale"},
            "ck_sourcesyncjob_error_code_set",
        ),
        (
            {"status": "failed", "error": "why", "error_code": "flaky", "finished_at": datetime.now(timezone.utc)},
            "ck_sourcesyncjob_error_code",
        ),
    ],
)
async def test_the_database_rejects_inconsistent_rows(
    db: AsyncSession, source: Source, fields: dict, constraint: str
) -> None:
    nested = await db.begin_nested()
    db.add(SourceSyncJob(source_id=source.id, **fields))
    # Quoted: "ck_sourcesyncjob_error" must not match "ck_sourcesyncjob_error_code".
    with pytest.raises(IntegrityError, match=f'"{constraint}"'):
        await db.flush()
    await nested.rollback()


@pytest.mark.asyncio
async def test_two_concurrent_inserts_queue_one_job(db_engine) -> None:
    """Two transactions asking at once (two clicks, or a click and the scheduler): one job.

    Real connections, not the test SAVEPOINT: the second insert must wait on the
    first's uncommitted row and then do nothing. Cleans up what it commits.
    """
    from sqlalchemy import delete
    from sqlalchemy.ext.asyncio import async_sessionmaker

    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    async with sessions.begin() as setup:
        src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLrace"})
        setup.add(src)
    try:
        now = datetime.now(timezone.utc)
        async with sessions() as first, sessions() as second:
            await first.begin()
            await second.begin()
            won = await source_sync_job_repo.insert_queued(first, src.id, now=now)
            waiting = asyncio.create_task(source_sync_job_repo.insert_queued(second, src.id, now=now))
            # The second insert blocks on the server until the first commits.
            with pytest.raises(TimeoutError):
                await asyncio.wait_for(asyncio.shield(waiting), 0.3)
            await first.commit()
            lost = await waiting
            await second.commit()
        assert won is not None and lost is None
        async with sessions() as check:
            active = await source_sync_job_repo.get_active(check, src.id)
            assert active is not None and active.id == won.id
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(SourceSyncJob).where(SourceSyncJob.source_id == src.id))
            await cleanup.execute(delete(Source).where(Source.id == src.id))


@pytest.mark.asyncio
@pytest.mark.parametrize("first_writer", ["sweep", "finish"])
async def test_the_stale_sweep_and_finish_race_to_one_outcome(db_engine, first_writer: str) -> None:
    """A sync finishing just as another request marks its job stale: whichever
    commits first wins and the other changes nothing (real connections)."""
    from sqlalchemy import delete
    from sqlalchemy.ext.asyncio import async_sessionmaker

    sessions = async_sessionmaker(db_engine, expire_on_commit=False)
    long_ago = datetime.now(timezone.utc) - STALE_AFTER - timedelta(minutes=1)
    async with sessions.begin() as setup:
        src = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLrace2"})
        setup.add(src)
        await setup.flush()
        job = SourceSyncJob(
            source_id=src.id, status="running", started_at=long_ago, created_at=long_ago, updated_at=long_ago
        )
        setup.add(job)
    now = datetime.now(timezone.utc)
    counts = SyncCounts(video_count=1, chapter_count=2, error_count=0, skipped_count=0, abandoned_count=0)

    def _sweep(db: AsyncSession):
        return source_sync_job_repo.fail_stale(
            db, stale_before=now - STALE_AFTER, now=now, error_code="stale", error=STALE_JOB_ERROR, source_ids=[src.id]
        )

    def _finish(db: AsyncSession):
        return source_sync_job_repo.finish(
            db, job.id, status="succeeded", now=now, error_code=None, error=None, counts=counts
        )

    try:
        async with sessions() as first, sessions() as second:
            await first.begin()
            await second.begin()
            first_op, second_op = (_sweep, _finish) if first_writer == "sweep" else (_finish, _sweep)
            assert await first_op(first)
            waiting = asyncio.create_task(second_op(second))
            # The second UPDATE waits on the first's row lock.
            with pytest.raises(TimeoutError):
                await asyncio.wait_for(asyncio.shield(waiting), 0.3)
            await first.commit()
            # Re-checked against the committed row: no longer running, so no change.
            assert not await waiting
            await second.commit()
        async with sessions() as check:
            final = await check.get(SourceSyncJob, job.id)
            assert final is not None
            if first_writer == "sweep":
                assert (final.status, final.error_code, final.video_count) == ("failed", "stale", 0)
            else:
                assert (final.status, final.error_code, final.video_count) == ("succeeded", None, 1)
    finally:
        async with sessions.begin() as cleanup:
            await cleanup.execute(delete(SourceSyncJob).where(SourceSyncJob.source_id == src.id))
            await cleanup.execute(delete(Source).where(Source.id == src.id))


@pytest.mark.asyncio
async def test_stopping_the_heartbeat_swallows_only_its_own_cancel() -> None:
    async def _beat() -> None:
        await asyncio.sleep(3600)

    quiet = asyncio.create_task(_beat())
    await asyncio.sleep(0)
    await source_sync_job_service._stop_heartbeat(quiet)  # its own cancel: swallowed
    assert quiet.cancelled()

    release = asyncio.Event()

    async def _slow_to_stop() -> None:
        try:
            await asyncio.sleep(3600)
        except asyncio.CancelledError:
            await release.wait()
            raise

    slow = asyncio.create_task(_slow_to_stop())
    await asyncio.sleep(0)
    stopper = asyncio.create_task(source_sync_job_service._stop_heartbeat(slow))
    await asyncio.sleep(0)
    stopper.cancel()  # the server shutting down while we wait for the heartbeat
    release.set()
    with pytest.raises(asyncio.CancelledError):
        await stopper


class _ScriptedQuiet:
    """A progress clock whose quiet time per beat is scripted."""

    def __init__(self, quiet: list[float]) -> None:
        self.quiet = quiet
        self.calls = 0

    def quiet_for(self) -> float:
        value = self.quiet[self.calls]
        self.calls += 1
        return value


@pytest.mark.asyncio
async def test_the_heartbeat_skips_the_touch_while_quiet_and_resumes_when_progress_returns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """MAX_QUIET counts from the last progress point; passing it pauses the touch, never ends the loop."""
    max_quiet = source_sync_job_service.MAX_QUIET.total_seconds()
    # moving, two beats past the limit (a step stuck), then the step recovers and progress lands again
    clock = _ScriptedQuiet([0.0, max_quiet, max_quiet + 600, 0.0, 0.0])
    touches: list[int] = []

    async def _touch(db, job_id, *, now):
        touches.append(clock.calls)
        return clock.calls < len(clock.quiet)  # on the last scripted beat the job reads as ended

    monkeypatch.setattr(source_sync_job_service, "HEARTBEAT_INTERVAL", timedelta(milliseconds=1))
    monkeypatch.setattr(source_sync_job_service.source_sync_job_repo, "touch", _touch)

    await asyncio.wait_for(source_sync_job_service._keep_alive(uuid.uuid4(), clock), timeout=5)

    assert touches == [1, 4, 5]  # beats 2 and 3 were quiet: no touch, and the loop went on to beat 4


@pytest.mark.asyncio
async def test_the_quiet_warning_is_logged_once_per_quiet_episode(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    max_quiet = source_sync_job_service.MAX_QUIET.total_seconds()
    # quiet for 4 beats, recovers, quiet for 3 more beats, then a beat that ends the loop
    clock = _ScriptedQuiet([max_quiet] * 4 + [0.0] + [max_quiet] * 3 + [0.0])

    async def _touch(db, job_id, *, now):
        return clock.calls < len(clock.quiet)

    monkeypatch.setattr(source_sync_job_service, "HEARTBEAT_INTERVAL", timedelta(milliseconds=1))
    monkeypatch.setattr(source_sync_job_service.source_sync_job_repo, "touch", _touch)

    with caplog.at_level("WARNING", logger=source_sync_job_service.logger.name):
        await asyncio.wait_for(source_sync_job_service._keep_alive(uuid.uuid4(), clock), timeout=5)

    warnings = [r for r in caplog.records if "no progress for MAX_QUIET" in r.getMessage()]
    assert len(warnings) == 2  # one per quiet episode, not one per beat


@pytest.mark.asyncio
async def test_each_recorded_progress_point_restarts_the_quiet_clock(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = [0.0]
    clocks: list[ProgressClock] = []
    quiet: list[float] = []

    def _clock(_loop_time) -> ProgressClock:
        clocks.append(ProgressClock(lambda: now[0]))
        return clocks[0]

    async def _idle(job_id, progress):
        return None

    async def _sync(source_id, sync_db, *, on_progress):
        now[0] = 100.0
        quiet.append(clocks[0].quiet_for())
        await on_progress(SyncStats(source_id=source_id))
        quiet.append(clocks[0].quiet_for())
        return SyncStats(source_id=source_id)

    started = await source_sync_job_service.start(source.id)
    assert started is not None
    monkeypatch.setattr(source_sync_job_service, "ProgressClock", _clock)
    monkeypatch.setattr(source_sync_job_service, "_keep_alive", _idle)
    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    await source_sync_job_service.run(started.job.id, source.id)

    assert quiet == [100.0, 0.0]


@pytest.mark.asyncio
async def test_a_running_job_cancelled_by_an_operator_ends_failed_and_the_source_syncs_again(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    db = bound_unit_of_work
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    assert await source_sync_job_repo.mark_running(db, started.job.id, now=datetime.now(timezone.utc))

    cancelled = await source_sync_job_service.cancel(source.id, started.job.id)

    assert cancelled is not None and cancelled.status == "failed" and cancelled.finished_at is not None
    assert (cancelled.error_code, cancelled.error) == ("cancelled", OPERATOR_CANCELLED_ERROR)
    again = await source_sync_job_service.start(source.id)
    assert again is not None and again.created and again.job.id != started.job.id


@pytest.mark.asyncio
async def test_the_sync_of_a_cancelled_job_stops_at_its_next_progress_point(
    orchestrator_session: AsyncSession, source: Source, monkeypatch: pytest.MonkeyPatch
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    reached_after_cancel = False

    async def _sync(source_id, sync_db, *, on_progress):
        nonlocal reached_after_cancel
        await on_progress(SyncStats(source_id=source_id, video_count=1))
        assert await source_sync_job_service.cancel(source_id, started.job.id) is not None
        await on_progress(SyncStats(source_id=source_id, video_count=2))
        reached_after_cancel = True
        return SyncStats(source_id=source_id)

    monkeypatch.setattr(source_sync_job_service.ingestion_orchestrator, "sync_source", _sync)

    assert await source_sync_job_service.run(started.job.id, source.id) == "failed"
    assert not reached_after_cancel
    job = await _reload(orchestrator_session, started.job.id)
    assert job.status == "failed" and job.error_code == "cancelled" and job.video_count == 1


@pytest.mark.asyncio
async def test_a_job_that_has_ended_or_belongs_to_another_source_cannot_be_cancelled(
    db: AsyncSession, bound_unit_of_work: AsyncSession, source: Source
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    other = Source(kind="youtube_playlist", config_json={"url": "https://www.youtube.com/playlist?list=PLother"})
    db.add(other)
    await db.flush()

    assert await source_sync_job_service.cancel(other.id, started.job.id) is None
    assert await source_sync_job_service.cancel(source.id, started.job.id) is not None
    assert await source_sync_job_service.cancel(source.id, started.job.id) is None


@pytest.mark.asyncio
async def test_a_source_deleted_while_its_sync_runs_can_still_have_the_job_cancelled(
    bound_unit_of_work: AsyncSession, source: Source
) -> None:
    started = await source_sync_job_service.start(source.id)
    assert started is not None
    source.deleted_at = datetime.now(timezone.utc)
    await bound_unit_of_work.flush()

    assert await source_sync_job_service.get_job(source.id, started.job.id) is None
    assert await source_sync_job_service.job_exists(source.id, started.job.id) is True
    assert await source_sync_job_service.cancel(source.id, started.job.id) is not None
