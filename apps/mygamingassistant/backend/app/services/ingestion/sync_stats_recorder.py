"""Write a sync's counts onto its source row (``config_json.last_sync_stats``)."""
from __future__ import annotations

import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.source import Source
from app.repositories.game import source_repo
from app.services.game.source_sync_job_mapper import sync_stats_to_counts
from app.services.ingestion.sync_stats import SyncStats

logger = logging.getLogger(__name__)


async def record_sync_stats(
    db: AsyncSession,
    source: Source,
    stats: SyncStats,
    *,
    errors: list[str] | None = None,
) -> None:
    """Persist the sync's counts (and failure reasons) onto the source row.

    Atomic: if the stats flush OR commit fails we roll back so the source row
    is not left with a half-applied config_json. The commit boundary and the
    commit-failure rollback are owned by the repo layer (record_sync_stats).
    """
    try:
        await source_repo.record_sync_stats(
            db,
            source,
            counts=sync_stats_to_counts(stats),
            succeeded=stats.failure_code is None,
            errors=errors,
        )
    except Exception as exc:
        # record_sync_stats already rolled back atomically; this catch is only
        # the structured-logging seam.
        logger.error(
            "sync_source: failed to update sync stats: source_id=%s error=%s",
            source.id, str(exc),
            exc_info=True,
        )
