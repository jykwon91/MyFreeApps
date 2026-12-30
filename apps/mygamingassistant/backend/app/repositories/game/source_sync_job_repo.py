"""SourceSyncJob repository — data access for the source_sync_job table.

Standalone functions like the other MGA repositories. The caller owns the
transaction; these only flush. Status changes are conditional UPDATEs on the
status a step expects, so a job another process already ended (a stale job
marked failed) is never moved back.
"""
from __future__ import annotations

import uuid
from collections.abc import Collection
from datetime import datetime

from sqlalchemy import column, delete, select, text, update, values
from sqlalchemy.dialects.postgresql import UUID, insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.sync_counts import SyncCounts
from app.core.source_sync_job_constants import (
    ACTIVE_STATUSES,
    FINISHED_STATUSES,
    STALE_AFTER,
    STATUS_FAILED,
    STATUS_QUEUED,
    STATUS_RUNNING,
)
from app.db.db_clock import db_clock
from app.db.sql_in_list import sql_in_list
from app.models.game.source_sync_job import SourceSyncJob

_ACTIVE_WHERE = text(f"status IN {sql_in_list(ACTIVE_STATUSES)}")


async def insert_queued(db: AsyncSession, source_id: uuid.UUID) -> SourceSyncJob | None:
    """Add a queued job for the source, or return None if it already has an active one.

    ``ON CONFLICT DO NOTHING`` on the one-active partial index: a concurrent
    insert for the same source waits for the other transaction and then does
    nothing, so two clicks can never start two syncs. The caller's retry
    after a lost race relies on READ COMMITTED (the app's isolation level):
    each statement sees rows committed before it.
    """
    stmt = (
        insert(SourceSyncJob)
        .values(
            id=uuid.uuid4(),
            source_id=source_id,
            status=STATUS_QUEUED,
            created_at=db_clock(),
            updated_at=db_clock(),
        )
        .on_conflict_do_nothing(index_elements=["source_id"], index_where=_ACTIVE_WHERE)
        .returning(SourceSyncJob.id)
    )
    job_id = (await db.execute(stmt)).scalar_one_or_none()
    if job_id is None:
        return None
    return await db.get(SourceSyncJob, job_id)


async def get_active(db: AsyncSession, source_id: uuid.UUID) -> SourceSyncJob | None:
    result = await db.execute(
        select(SourceSyncJob).where(
            SourceSyncJob.source_id == source_id,
            SourceSyncJob.status.in_(ACTIVE_STATUSES),
        )
    )
    return result.scalar_one_or_none()


async def get_for_source(
    db: AsyncSession, source_id: uuid.UUID, job_id: uuid.UUID
) -> SourceSyncJob | None:
    """The job, only if it belongs to the source."""
    result = await db.execute(
        select(SourceSyncJob).where(
            SourceSyncJob.id == job_id,
            SourceSyncJob.source_id == source_id,
        )
    )
    return result.scalar_one_or_none()


async def latest_by_source(
    db: AsyncSession, source_ids: Collection[uuid.UUID]
) -> dict[uuid.UUID, SourceSyncJob]:
    """Each source's newest job, by source id (sources with none are left out).

    One index probe per source (newest first on ix_sourcesyncjob_source_created,
    LIMIT 1), so the cost follows the number of sources, not their job history.
    """
    if not source_ids:
        return {}
    ids = values(column("source_id", UUID(as_uuid=True)), name="ids").data(
        [(source_id,) for source_id in source_ids]
    )
    newest = (
        select(SourceSyncJob.id)
        .where(SourceSyncJob.source_id == ids.c.source_id)
        .order_by(SourceSyncJob.created_at.desc(), SourceSyncJob.id.desc())
        .limit(1)
        .correlate(ids)
        .scalar_subquery()
    )
    result = await db.execute(
        select(SourceSyncJob).where(SourceSyncJob.id.in_(select(newest).select_from(ids)))
    )
    return {job.source_id: job for job in result.scalars().all()}


async def fail_stale(
    db: AsyncSession,
    *,
    error_code: str,
    error: str,
    source_ids: Collection[uuid.UUID],
) -> int:
    """Mark failed the sources' active jobs not touched for ``STALE_AFTER``; returns how many.

    Touch times and this cutoff are all the database's clock, so a worker's skewed clock can't
    keep a dead sync's job alive or fail a live one.
    """
    stmt = (
        update(SourceSyncJob)
        .where(
            SourceSyncJob.source_id.in_(list(source_ids)),
            SourceSyncJob.status.in_(ACTIVE_STATUSES),
            SourceSyncJob.updated_at < db_clock() - STALE_AFTER,
        )
        .values(status=STATUS_FAILED, error_code=error_code, error=error, finished_at=db_clock(), updated_at=db_clock())
    )
    result = await db.execute(stmt)
    return result.rowcount


async def cancel_active(
    db: AsyncSession, job_id: uuid.UUID, source_id: uuid.UUID, *, error_code: str, error: str
) -> bool:
    """queued/running → failed for the source's job; False if it is missing or no longer active."""
    result = await db.execute(
        update(SourceSyncJob)
        .where(
            SourceSyncJob.id == job_id,
            SourceSyncJob.source_id == source_id,
            SourceSyncJob.status.in_(ACTIVE_STATUSES),
        )
        .values(status=STATUS_FAILED, error_code=error_code, error=error, finished_at=db_clock(), updated_at=db_clock())
    )
    return result.rowcount == 1


async def delete_finished_before(db: AsyncSession, *, before: datetime) -> int:
    """Delete finished jobs that ended before ``before``, never a source's newest job; returns how many."""
    newest = (
        select(SourceSyncJob.id)
        .distinct(SourceSyncJob.source_id)
        .order_by(SourceSyncJob.source_id, SourceSyncJob.created_at.desc(), SourceSyncJob.id.desc())
    )
    stmt = delete(SourceSyncJob).where(
        SourceSyncJob.status.in_(FINISHED_STATUSES),
        SourceSyncJob.finished_at < before,
        SourceSyncJob.id.not_in(newest),
    )
    result = await db.execute(stmt)
    return result.rowcount


async def mark_running(db: AsyncSession, job_id: uuid.UUID) -> bool:
    """queued → running; False if the job is no longer queued."""
    result = await db.execute(
        update(SourceSyncJob)
        .where(SourceSyncJob.id == job_id, SourceSyncJob.status == STATUS_QUEUED)
        .values(status=STATUS_RUNNING, started_at=db_clock(), updated_at=db_clock())
    )
    return result.rowcount == 1


async def touch(db: AsyncSession, job_id: uuid.UUID) -> bool:
    """Mark a running job alive; False if it is no longer running."""
    result = await db.execute(
        update(SourceSyncJob)
        .where(SourceSyncJob.id == job_id, SourceSyncJob.status == STATUS_RUNNING)
        .values(updated_at=db_clock())
    )
    return result.rowcount == 1


async def record_progress(
    db: AsyncSession,
    job_id: uuid.UUID,
    *,
    counts: SyncCounts,
) -> bool:
    """Store a running job's counts so far (also its liveness); False if it is no longer running."""
    result = await db.execute(
        update(SourceSyncJob)
        .where(SourceSyncJob.id == job_id, SourceSyncJob.status == STATUS_RUNNING)
        .values(**counts.as_dict(), updated_at=db_clock())
    )
    return result.rowcount == 1


async def finish(
    db: AsyncSession,
    job_id: uuid.UUID,
    *,
    status: str,
    error_code: str | None,
    error: str | None,
    counts: SyncCounts | None,
) -> bool:
    """running → succeeded/failed; False if the job is no longer running.

    ``counts`` None keeps the last recorded progress (a sync that raised has
    no final counts).
    """
    values: dict[str, object] = {
        "status": status,
        "error_code": error_code,
        "error": error,
        "finished_at": db_clock(),
        "updated_at": db_clock(),
    }
    if counts is not None:
        values.update(counts.as_dict())
    result = await db.execute(
        update(SourceSyncJob)
        .where(SourceSyncJob.id == job_id, SourceSyncJob.status == STATUS_RUNNING)
        .values(**values)
    )
    return result.rowcount == 1
