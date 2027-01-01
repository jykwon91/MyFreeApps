"""IngestionChapter — one chapter of a video, claimed and finished by the source sync.

``uq_ingestionchapter_video_start`` makes (youtube_video_id,
chapter_start_seconds) the chapter's identity across every source. A sync
claims a chapter with ``INSERT ... ON CONFLICT`` before any frame or Claude
work, so two syncs (two sources listing the same video) never both ingest it.
The claim becomes ``lineup`` in the same transaction that inserts the lineup
row, or ``skipped`` when the chapter was judged not a lineup. A failed attempt
leaves ``failed`` (the next sync claims it again) until ``attempt_count``
reaches ``MAX_CHAPTER_ATTEMPTS``, then ``abandoned``. Hiding the lineup later
leaves the row ``lineup``: a rejected chapter is not ingested again.

One row serves every source: a ``skipped`` verdict was reached with the hints
(game/map/agent) of whichever source claimed the chapter first, and holds for
the others. Hand-made batches (``scripts/ingest_agent.py``) and the pack
import write lineups without touching the ledger.

youtube_video_id FK → ingestion_video.youtube_video_id (ON DELETE CASCADE).
lineup_id FK → lineup (ON DELETE SET NULL; lineups are only hidden, so in
practice it stays set).
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.ingestion_ledger_constants import (
    INGESTION_CHAPTER_OUTCOMES,
    OUTCOME_LINEUP,
    OUTCOME_MAX_LENGTH,
    YOUTUBE_VIDEO_ID_MAX_LENGTH,
)
from app.db.base import Base
from app.db.sql_in_list import sql_in_list


class IngestionChapter(Base):
    __tablename__ = "ingestion_chapter"
    __table_args__ = (
        UniqueConstraint(
            "youtube_video_id", "chapter_start_seconds", name="uq_ingestionchapter_video_start"
        ),
        CheckConstraint(
            f"outcome IN {sql_in_list(INGESTION_CHAPTER_OUTCOMES)}",
            name="ck_ingestionchapter_outcome",
        ),
        CheckConstraint("chapter_start_seconds >= 0", name="ck_ingestionchapter_start"),
        CheckConstraint("attempt_count >= 0", name="ck_ingestionchapter_attempt_count"),
        CheckConstraint(
            f"outcome = '{OUTCOME_LINEUP}' OR lineup_id IS NULL", name="ck_ingestionchapter_lineup_id"
        ),
        Index("ix_ingestionchapter_lineup_id", "lineup_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    youtube_video_id: Mapped[str] = mapped_column(
        String(YOUTUBE_VIDEO_ID_MAX_LENGTH),
        ForeignKey("ingestion_video.youtube_video_id", ondelete="CASCADE"),
        nullable=False,
    )
    chapter_start_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    outcome: Mapped[str] = mapped_column(String(OUTCOME_MAX_LENGTH), nullable=False)
    # Attempts used: each claim takes one (a takeover of a dead sync's claim
    # included); a failed classifier call hands its one back.
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    lineup_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("lineup.id", ondelete="SET NULL"),
        nullable=True,
    )
    # When the current claim was taken; also its fencing token: a sync finishes
    # or releases only the claim it took, never one another sync took over.
    claimed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )
