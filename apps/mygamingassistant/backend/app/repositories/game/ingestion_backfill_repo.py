"""Queries for ``ingestion_ledger_backfill``: videos whose lineups predate the ledger (migration 0071)."""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import OUTCOME_LINEUP
from app.models.game.ingestion_chapter import IngestionChapter
from app.models.game.ingestion_video import IngestionVideo
from app.models.game.lineup import Lineup
from app.repositories.game.unledgered_lineup import UnledgeredLineup

_PENDING_PREFIX = "pending/"


async def unledgered_source_lineups(db: AsyncSession) -> dict[str, list[UnledgeredLineup]]:
    """Each video that has a source-synced lineup and no ledger row, with EVERY lineup of it (oldest first).

    A source-less lineup of the same video (a hand-made batch, the pack import) is returned too: the proof that
    the sync made the whole video has to see it.
    """
    synced = select(Lineup.youtube_video_id).where(Lineup.source_id.is_not(None)).scalar_subquery()
    rows = await db.execute(
        select(
            Lineup.youtube_video_id,
            Lineup.id,
            Lineup.chapter_start_seconds,
            Lineup.source_id.is_not(None),
            Lineup.stand_screenshot_url.startswith(_PENDING_PREFIX) & Lineup.aim_screenshot_url.startswith(_PENDING_PREFIX),
        )
        .outerjoin(IngestionVideo, IngestionVideo.youtube_video_id == Lineup.youtube_video_id)
        .where(Lineup.youtube_video_id.in_(synced), IngestionVideo.id.is_(None))
        .order_by(Lineup.youtube_video_id, Lineup.created_at, Lineup.id)
    )
    by_video: dict[str, list[UnledgeredLineup]] = {}
    for video_id, lineup_id, start, source_synced, untouched in rows.all():
        by_video.setdefault(video_id, []).append(UnledgeredLineup(lineup_id, start, bool(source_synced), bool(untouched)))
    return by_video


async def adopt_video(db: AsyncSession, video_id: str, chapters: dict[int, uuid.UUID], *, now: datetime) -> None:
    """Add the video's (incomplete) ledger row and one ``lineup`` chapter row per entry (start -> lineup id).

    Re-runnable: a row that exists is left as it is.  Commits, like every ledger write.
    """
    await db.execute(
        insert(IngestionVideo).values(youtube_video_id=video_id).on_conflict_do_nothing(index_elements=["youtube_video_id"])
    )
    for start, lineup_id in chapters.items():
        await db.execute(
            insert(IngestionChapter)
            .values(
                youtube_video_id=video_id,
                chapter_start_seconds=start,
                outcome=OUTCOME_LINEUP,
                lineup_id=lineup_id,
                claimed_at=now,
                created_at=now,
                updated_at=now,
            )
            .on_conflict_do_nothing(constraint="uq_ingestionchapter_video_start")
        )
    await db.commit()
