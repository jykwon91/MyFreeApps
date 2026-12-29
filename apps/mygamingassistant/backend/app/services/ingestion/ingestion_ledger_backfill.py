"""Bring videos ingested before the ledger (migration 0071) into it, so the next sync does only their missing chapters.

``ingestion_ledger.videos_to_skip`` leaves a video that has lineups but no ``ingestion_video`` row alone for good:
its lineups may have come some other way, with chapter starts that need not match YouTube's. A video the sync itself
half-ingested is the exception this adopts, and only when it can prove so: every lineup is source-synced, still on its
``pending/`` frames, and starts at a chapter the video has today.  Anything else is left alone, with the reason.
The video's row is left incomplete; the next sync claims its other chapters and completes it.

Run it on the authoring database only (the one the sync fills): a database filled from the pack holds accepted
lineups only, so every video there looks half-ingested, and adopting it would make the next sync download it again
and re-ingest the chapters that were rejected or hidden.  A video that was in fact fully ingested before the ledger
is adopted too: its next sync downloads it once more, and each chapter it had rejected costs a classifier call.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.game import ingestion_backfill_repo
from app.services.ingestion.chapter_parser import filter_lineup_chapters, parse_chapters
from app.services.ingestion.ledger_backfill_stats import LedgerBackfillStats
from app.services.ingestion.youtube_fetcher import YouTubeFetchError, fetch_video_detail

logger = logging.getLogger(__name__)


async def backfill_ledger(db: AsyncSession, *, dry_run: bool = False) -> LedgerBackfillStats:
    """Adopt every provably sync-made video (``dry_run``: only count them, and never commit).

    Either way the session's transaction ends after the read, as the lookups below go to YouTube. A real run commits
    it; a dry run rolls it back, so changes the caller had pending on ``db`` are discarded, never committed.
    """
    stats = LedgerBackfillStats()
    candidates = await ingestion_backfill_repo.unledgered_source_lineups(db)
    if dry_run:
        await db.rollback()
    else:
        await db.commit()
    for video_id, lineups in candidates.items():
        if not all(lineup.source_synced for lineup in lineups):
            stats.skipped[video_id] = "a lineup is not source-synced"
            continue
        if any(lineup.chapter_start_seconds is None for lineup in lineups):
            stats.skipped[video_id] = "a lineup has no chapter start"
            continue
        if not all(lineup.untouched for lineup in lineups):
            stats.skipped[video_id] = "a lineup's frames are no longer at their pending/ keys"
            continue
        try:
            meta = await fetch_video_detail(video_id)
        except YouTubeFetchError as exc:
            stats.skipped[video_id] = f"its details could not be fetched ({exc.error_type})"
            continue
        chapters = filter_lineup_chapters(
            parse_chapters(description=meta.description, video_duration=meta.duration, native_chapters=meta.chapters or None),
            video_title=meta.title,
        )
        current = {chapter.start_seconds for chapter in chapters}
        starts = {lineup.chapter_start_seconds for lineup in lineups}
        if not starts <= current:
            stats.skipped[video_id] = f"lineup starts {sorted(starts - current)} are not chapters of the video today"
            continue
        first_lineup_of: dict[int, uuid.UUID] = {}
        for lineup in lineups:
            first_lineup_of.setdefault(lineup.chapter_start_seconds, lineup.id)
        if not dry_run:
            await ingestion_backfill_repo.adopt_video(db, video_id, first_lineup_of, now=datetime.now(timezone.utc))
        stats.adopted.append(video_id)
        stats.chapters_adopted += len(first_lineup_of)
    for video_id, reason in stats.skipped.items():
        logger.info("ledger backfill: left %s alone: %s", video_id, reason)
    return stats
