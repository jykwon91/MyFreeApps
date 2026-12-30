"""SourceSyncJob row → API schema, and a sync's running stats → the stored counts."""
from __future__ import annotations

from app.core.sync_counts import SyncCounts
from app.models.game.source_sync_job import SourceSyncJob
from app.schemas.game.source_sync_job_read import SourceSyncJobRead
from app.schemas.game.sync_stats_read import SyncStatsRead
from app.services.ingestion.sync_stats import SyncStats


def sync_stats_to_counts(stats: SyncStats) -> SyncCounts:
    return SyncCounts(
        video_count=stats.video_count,
        chapter_count=stats.chapter_count,
        error_count=stats.error_count,
        skipped_count=stats.skipped_count,
        abandoned_count=stats.abandoned_count,
    )


def source_sync_job_to_read(job: SourceSyncJob) -> SourceSyncJobRead:
    return SourceSyncJobRead(
        id=job.id,
        source_id=job.source_id,
        status=job.status,
        stats=SyncStatsRead(
            video_count=job.video_count,
            chapter_count=job.chapter_count,
            error_count=job.error_count,
            skipped_count=job.skipped_count,
            abandoned_count=job.abandoned_count,
        ),
        error_code=job.error_code,
        error=job.error,
        created_at=job.created_at,
        started_at=job.started_at,
        finished_at=job.finished_at,
        last_activity_at=job.updated_at,
    )
