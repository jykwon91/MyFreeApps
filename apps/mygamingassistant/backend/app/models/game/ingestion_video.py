"""IngestionVideo — a YouTube video the source sync has started ingesting.

Keyed by ``youtube_video_id`` alone, not by source: two sources that list the
same video share its row, so the video is ingested once. ``completed_at`` is
set when every lineup chapter of the video has a finished ``ingestion_chapter``
row (or it had none); a sync skips completed videos without fetching them.
A row with ``completed_at`` NULL is a video a sync stopped partway through
(crash, restart, cancelled job): the next sync resumes its remaining chapters.

A video with lineup rows but no ``ingestion_video`` row got its lineups some
other way (ingested before migration 0071, a hand-made batch, the pack) and
is skipped as before.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import DateTime, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.ingestion_ledger_constants import YOUTUBE_VIDEO_ID_MAX_LENGTH
from app.db.base import Base


class IngestionVideo(Base):
    __tablename__ = "ingestion_video"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    youtube_video_id: Mapped[str] = mapped_column(
        String(YOUTUBE_VIDEO_ID_MAX_LENGTH), nullable=False, unique=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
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
