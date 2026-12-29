"""The running counts of one source sync (``ingestion_orchestrator.sync_source``)."""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field


@dataclass
class SyncStats:
    source_id: uuid.UUID
    video_count: int = 0
    chapter_count: int = 0
    error_count: int = 0
    # Listed entries YouTube marks unavailable (private, deleted, members-only).
    skipped_count: int = 0
    # Chapters this sync used the last attempt of: no sync tries them again until an operator resets them
    # (``python -m app.cli reset-ingestion-chapter``).
    abandoned_count: int = 0
    errors: list[str] = field(default_factory=list)
    # Set (by ``fail``) when the sync failed as a whole: unusable hints, the
    # video list could not be fetched, the source is gone, or every new video
    # failed. ``failure_code`` is one of ``SOURCE_SYNC_ERROR_CODES``;
    # ``failure_reason`` a short operator-facing reason: error codes and our
    # own messages, never an upstream error body. Both None when the sync
    # succeeded, even with some per-video or per-chapter errors.
    failure_code: str | None = None
    failure_reason: str | None = None

    def fail(self, code: str, reason: str) -> None:
        self.failure_code = code
        self.failure_reason = reason
