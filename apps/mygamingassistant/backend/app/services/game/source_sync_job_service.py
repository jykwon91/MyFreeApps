"""Source sync jobs: ask for a sync, run it, and read its state.

The execution model is unchanged: the API's sync button runs the sync as a
FastAPI BackgroundTask in the API process, and the scheduler process's
sync_all_sources runs each source in turn. Both go through ``start`` + ``run``,
so a source never syncs twice at once whoever asked.

Every status change commits on its own (``unit_of_work``), so the job row shows
the sync's state while it runs. ``run`` never raises: whatever the sync does,
the job ends succeeded or failed with a short reason (the detail goes to the
log). While the sync runs, a heartbeat task touches its job every
``HEARTBEAT_INTERVAL``. A job whose process died is never ended by ``run``;
``_fail_stale`` marks it failed once it has gone ``STALE_AFTER`` untouched,
whenever a sync is asked for or a job is read. A sync whose job was marked
stale while it was in fact still alive stops at its next progress point
(``SyncJobSuperseded``), so it never ingests beside the sync that replaced it. Doing it on those paths (rather than in a
scheduler sweep) means the operator's next look or click sees the truth even
when the scheduler process isn't running, as on a local full-auth run.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Collection
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import (
    CANCELLED_ERROR,
    ERROR_CODE_CANCELLED,
    ERROR_CODE_STALE,
    ERROR_CODE_UNEXPECTED,
    ERROR_MAX_LENGTH,
    HEARTBEAT_INTERVAL,
    JOB_RETENTION,
    MAX_QUIET,
    OPERATOR_CANCELLED_ERROR,
    STALE_AFTER,
    STALE_JOB_ERROR,
    STATUS_FAILED,
    STATUS_SUCCEEDED,
)
from app.core.truncate_text import truncate_text
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.game.source_sync_job import SourceSyncJob
from app.repositories.game import source_sync_job_repo
from app.repositories.game.source_repo import get_source
from app.services.game.source_sync_job_mapper import sync_stats_to_counts
from app.services.game.source_sync_job_start import SourceSyncJobStart
from app.services.game.sync_job_superseded import SyncJobSuperseded
from app.services.game.sync_progress_clock import ProgressClock
from app.services.ingestion import ingestion_orchestrator
from app.services.ingestion.sync_stats import SyncStats

logger = logging.getLogger(__name__)

# Inserting can lose to a job that ends between our insert and our read of the
# active one; one more insert then succeeds.
_START_ATTEMPTS = 2


def _now() -> datetime:
    return datetime.now(timezone.utc)


async def _fail_stale(db: AsyncSession, source_ids: Collection[uuid.UUID], now: datetime) -> None:
    failed = await source_sync_job_repo.fail_stale(
        db,
        stale_before=now - STALE_AFTER,
        now=now,
        error_code=ERROR_CODE_STALE,
        error=STALE_JOB_ERROR,
        source_ids=source_ids,
    )
    if failed:
        logger.warning("source_sync_job: marked %d stale job(s) failed: source_ids=%s", failed, list(source_ids))


async def start(source_id: uuid.UUID) -> SourceSyncJobStart | None:
    """Queue a sync for the source, or return its active job; None if the source doesn't exist.

    The caller runs a created job (``run``); an existing one is already running
    somewhere.
    """
    async with unit_of_work() as db:
        if await get_source(db, source_id) is None:
            return None
        now = _now()
        await _fail_stale(db, [source_id], now)
        for _ in range(_START_ATTEMPTS):
            job = await source_sync_job_repo.insert_queued(db, source_id, now=now)
            if job is not None:
                logger.info("source_sync_job: queued: source_id=%s job_id=%s", source_id, job.id)
                return SourceSyncJobStart(job=job, created=True)
            active = await source_sync_job_repo.get_active(db, source_id)
            if active is not None:
                return SourceSyncJobStart(job=active, created=False)
    raise RuntimeError(f"source {source_id}: could neither queue a sync job nor find its active one")


async def _record_progress(job_id: uuid.UUID, stats: SyncStats) -> None:
    """Store the running counts (the job's heartbeat).

    Raises ``SyncJobSuperseded`` when the job is no longer running: it was
    marked stale and a new sync may have started, so this one must stop
    instead of ingesting the same videos beside it. A database error is
    logged and the sync goes on; if it lasts, the job goes stale and the next
    heartbeat stops the sync.
    """
    try:
        async with unit_of_work() as db:
            still_running = await source_sync_job_repo.record_progress(
                db, job_id, now=_now(), counts=sync_stats_to_counts(stats)
            )
    except Exception:
        logger.warning("source_sync_job: progress not recorded: job_id=%s", job_id, exc_info=True)
        return
    if not still_running:
        raise SyncJobSuperseded(f"sync job {job_id} is no longer running")


async def _finish(
    job_id: uuid.UUID,
    status: str,
    *,
    error_code: str | None = None,
    error: str | None = None,
    stats: SyncStats | None = None,
) -> None:
    bounded = truncate_text(error, ERROR_MAX_LENGTH) if error else None
    try:
        async with unit_of_work() as db:
            finished = await source_sync_job_repo.finish(
                db,
                job_id,
                status=status,
                now=_now(),
                error_code=error_code,
                error=bounded,
                counts=sync_stats_to_counts(stats) if stats else None,
            )
    except Exception:
        # The job stays running until it goes stale, then reads as failed.
        logger.error("source_sync_job: result not recorded: job_id=%s status=%s", job_id, status, exc_info=True)
        return
    if not finished:
        logger.warning("source_sync_job: job was no longer running when it ended (marked stale?): job_id=%s", job_id)


async def _keep_alive(job_id: uuid.UUID, progress: ProgressClock) -> None:
    """Touch the running job every HEARTBEAT_INTERVAL until cancelled or the job is found no longer running.

    While the sync has made no progress point for MAX_QUIET (taken to be blocked in a step that never returns) the
    touch is skipped, so the job goes stale, and one warning is logged per quiet episode. The loop goes on: if the
    step recovers and a progress point lands, the next beat touches the job again. Because the touch is skipped
    while quiet, a job reaped meanwhile is not noticed: the loop then ends only on cancel, once the step returns.
    """
    warned = False
    while True:
        await asyncio.sleep(HEARTBEAT_INTERVAL.total_seconds())
        if progress.quiet_for() >= MAX_QUIET.total_seconds():
            if not warned:
                logger.warning("source_sync_job: no progress for MAX_QUIET, not kept alive: job_id=%s", job_id)
                warned = True
            continue
        warned = False
        try:
            async with unit_of_work() as db:
                alive = await source_sync_job_repo.touch(db, job_id, now=_now())
        except Exception:
            logger.warning("source_sync_job: heartbeat not recorded: job_id=%s", job_id, exc_info=True)
            continue
        if not alive:
            return


async def _stop_heartbeat(heartbeat: asyncio.Task[None]) -> None:
    """Cancel the heartbeat and wait for it to end.

    ``asyncio.wait`` never raises the heartbeat's own CancelledError, but a
    cancellation aimed at the current task (server shutdown while we wait)
    still propagates. ``_keep_alive`` catches its errors, so none is lost.
    """
    heartbeat.cancel()
    await asyncio.wait({heartbeat})


async def run(job_id: uuid.UUID, source_id: uuid.UUID) -> str:
    """Run a queued job's sync and record how it ended; returns the final status.

    Never raises, except to pass on a cancellation (server shutdown), after
    recording the job as failed.
    """
    try:
        async with unit_of_work() as db:
            started = await source_sync_job_repo.mark_running(db, job_id, now=_now())
    except Exception:
        logger.error("source_sync_job: could not start: job_id=%s", job_id, exc_info=True)
        return STATUS_FAILED
    if not started:
        logger.warning("source_sync_job: job was no longer queued, not run: job_id=%s", job_id)
        return STATUS_FAILED

    progress = ProgressClock(asyncio.get_running_loop().time)

    async def on_progress(stats: SyncStats) -> None:
        await _record_progress(job_id, stats)
        progress.mark()

    heartbeat = asyncio.create_task(_keep_alive(job_id, progress))
    try:
        async with AsyncSessionLocal() as sync_db:
            stats = await ingestion_orchestrator.sync_source(source_id, sync_db, on_progress=on_progress)
    except SyncJobSuperseded:
        # The row was already ended (failed, stale) by whoever superseded it.
        logger.warning("source_sync_job: sync stopped, its job was ended by someone else (stale or cancelled): job_id=%s", job_id)
        return STATUS_FAILED
    except asyncio.CancelledError:
        # Best effort: the shielded write can still be cut off when the event
        # loop closes; the job then goes stale and reads as failed.
        logger.warning("source_sync_job: sync cancelled: job_id=%s", job_id)
        await asyncio.shield(
            _finish(job_id, STATUS_FAILED, error_code=ERROR_CODE_CANCELLED, error=CANCELLED_ERROR)
        )
        raise
    except Exception as exc:
        logger.error("source_sync_job: sync raised: job_id=%s source_id=%s", job_id, source_id, exc_info=True)
        await _finish(
            job_id,
            STATUS_FAILED,
            error_code=ERROR_CODE_UNEXPECTED,
            error=f"The sync stopped on an unexpected error ({type(exc).__name__}).",
        )
        return STATUS_FAILED
    finally:
        await _stop_heartbeat(heartbeat)

    status = STATUS_FAILED if stats.failure_code else STATUS_SUCCEEDED
    await _finish(job_id, status, error_code=stats.failure_code, error=stats.failure_reason, stats=stats)
    logger.info(
        "source_sync_job: %s: job_id=%s source_id=%s videos=%d chapters=%d errors=%d skipped=%d abandoned=%d",
        status, job_id, source_id, stats.video_count, stats.chapter_count, stats.error_count,
        stats.skipped_count, stats.abandoned_count,
    )
    return status


async def job_exists(source_id: uuid.UUID, job_id: uuid.UUID) -> bool:
    """Whether the job is the source's, whether or not the source has since been deleted (its sync may still run)."""
    async with unit_of_work() as db:
        return await source_sync_job_repo.get_for_source(db, source_id, job_id) is not None


async def cancel(source_id: uuid.UUID, job_id: uuid.UUID) -> SourceSyncJob | None:
    """End the source's queued or running job as cancelled by an operator; None if it isn't active.

    The row is what the sync checks: at its next progress point it finds the job no longer running and stops
    (``SyncJobSuperseded``), and the source can be synced again at once. A step blocked in an executor thread can't
    be interrupted, so it runs on until it returns; the chapter claims keep a new sync off its chapter meanwhile.
    """
    async with unit_of_work() as db:
        cancelled = await source_sync_job_repo.cancel_active(
            db, job_id, source_id, now=_now(), error_code=ERROR_CODE_CANCELLED, error=OPERATOR_CANCELLED_ERROR
        )
        if not cancelled:
            return None
        logger.warning("source_sync_job: cancelled by an operator: source_id=%s job_id=%s", source_id, job_id)
        return await source_sync_job_repo.get_for_source(db, source_id, job_id)


async def purge_old(*, now: datetime | None = None) -> int:
    """Delete finished jobs older than ``JOB_RETENTION`` (each source keeps its newest); returns how many."""
    cutoff = (now or _now()) - JOB_RETENTION
    async with unit_of_work() as db:
        deleted = await source_sync_job_repo.delete_finished_before(db, before=cutoff)
    logger.info("source_sync_job: purged %d finished job(s) older than %s", deleted, cutoff.isoformat())
    return deleted


async def get_job(source_id: uuid.UUID, job_id: uuid.UUID) -> SourceSyncJob | None:
    """The source's job, or None if either is missing (or the source is deleted)."""
    async with unit_of_work() as db:
        if await get_source(db, source_id) is None:
            return None
        await _fail_stale(db, [source_id], _now())
        return await source_sync_job_repo.get_for_source(db, source_id, job_id)


async def latest_by_source(source_ids: Collection[uuid.UUID]) -> dict[uuid.UUID, SourceSyncJob]:
    """Each source's newest job, by source id."""
    if not source_ids:
        return {}
    async with unit_of_work() as db:
        await _fail_stale(db, source_ids, _now())
        return await source_sync_job_repo.latest_by_source(db, source_ids)
