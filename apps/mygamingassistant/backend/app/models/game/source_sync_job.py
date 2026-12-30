"""SourceSyncJob — one sync of a source, from the moment it is asked for.

source_id FK → source (ON DELETE CASCADE; sources are only ever soft-deleted,
so in practice jobs stay with their source).

Lifecycle (``source_sync_job_service``): ``queued`` when the sync is asked for
→ ``running`` when it starts → ``succeeded`` or ``failed`` when it ends. Each
step commits on its own, so the row shows the sync's state while it runs.
``updated_at`` is bumped after every chapter and every video: an active job
not touched for ``STALE_AFTER`` belonged to a process that died and is marked
failed when next read or when a new sync is asked for.

``uq_sourcesyncjob_one_active`` lets a source have at most one queued/running
job, so asking twice returns the running job instead of starting a second sync.

The counts mirror ``config_json.last_sync_stats`` (video_count, chapter_count,
error_count, skipped_count, abandoned_count) for this one run; the source keeps the latest run's
in its config. A failed job has both ``error_code`` (stable, one of
``SOURCE_SYNC_ERROR_CODES``, what the UI routes on) and ``error`` (a short
reason: never a stack trace or an upstream error body).
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.source_sync_job_constants import (
    ACTIVE_STATUSES,
    ERROR_CODE_MAX_LENGTH,
    ERROR_MAX_LENGTH,
    FINISHED_STATUSES,
    SOURCE_SYNC_ERROR_CODES,
    SOURCE_SYNC_JOB_STATUSES,
    STATUS_FAILED,
    STATUS_QUEUED,
)
from app.db.base import Base
from app.db.sql_in_list import sql_in_list


class SourceSyncJob(Base):
    __tablename__ = "source_sync_job"
    __table_args__ = (
        CheckConstraint(
            f"status IN {sql_in_list(SOURCE_SYNC_JOB_STATUSES)}",
            name="ck_sourcesyncjob_status",
        ),
        CheckConstraint(
            f"(status IN {sql_in_list(FINISHED_STATUSES)}) = (finished_at IS NOT NULL)",
            name="ck_sourcesyncjob_finished_at",
        ),
        # Queued: not started. Running/succeeded: started. Failed: either (a
        # queued job can be marked stale before it ever starts).
        CheckConstraint(
            f"CASE status WHEN '{STATUS_QUEUED}' THEN started_at IS NULL "
            f"WHEN '{STATUS_FAILED}' THEN TRUE "
            "ELSE started_at IS NOT NULL END",
            name="ck_sourcesyncjob_started_at",
        ),
        CheckConstraint(
            f"(status = '{STATUS_FAILED}') = (error IS NOT NULL)",
            name="ck_sourcesyncjob_error",
        ),
        CheckConstraint(
            f"(status = '{STATUS_FAILED}') = (error_code IS NOT NULL)",
            name="ck_sourcesyncjob_error_code_set",
        ),
        CheckConstraint(
            f"error_code IN {sql_in_list(SOURCE_SYNC_ERROR_CODES)}",
            name="ck_sourcesyncjob_error_code",
        ),
        CheckConstraint(
            "video_count >= 0 AND chapter_count >= 0 AND error_count >= 0 AND skipped_count >= 0 "
            "AND abandoned_count >= 0",
            name="ck_sourcesyncjob_counts",
        ),
        Index(
            "uq_sourcesyncjob_one_active",
            "source_id",
            unique=True,
            postgresql_where=text(f"status IN {sql_in_list(ACTIVE_STATUSES)}"),
        ),
        # The FK's index, and the "latest job per source" read (newest first).
        Index("ix_sourcesyncjob_source_created", "source_id", text("created_at DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    source_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("source.id", ondelete="CASCADE"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    video_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    chapter_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    error_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    skipped_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    abandoned_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    error_code: Mapped[Optional[str]] = mapped_column(String(ERROR_CODE_MAX_LENGTH), nullable=True)
    error: Mapped[Optional[str]] = mapped_column(String(ERROR_MAX_LENGTH), nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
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
