"""Transcript retention: hard-delete tutor sessions idle past the retention window.

A session's encrypted turns go with it via ``ON DELETE CASCADE``. Never log
transcript text -- only counts.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.core.retention import PURGE_BATCH_SIZE
from app.db.session import unit_of_work
from app.repositories.tutor import tutor_session_repository

logger = logging.getLogger(__name__)


async def purge_expired_sessions(now: datetime | None = None) -> int:
    """Delete every session idle for ``ltutor_transcript_retention_days``, a batch per
    transaction so one long delete never holds locks. Returns how many sessions went."""
    moment = now or datetime.now(timezone.utc)
    if moment.utcoffset() is None:
        raise ValueError("purge_expired_sessions needs a timezone-aware 'now'")
    cutoff = moment - timedelta(days=settings.ltutor_transcript_retention_days)
    deleted = 0
    while True:
        async with unit_of_work() as db:
            batch = await tutor_session_repository.delete_idle_since(db, cutoff, PURGE_BATCH_SIZE)
        deleted += batch
        if batch < PURGE_BATCH_SIZE:
            break
    if deleted:
        logger.info("Purged %d tutor sessions idle past %d days", deleted, settings.ltutor_transcript_retention_days)
    return deleted
