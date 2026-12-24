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
    errors: list[str] = field(default_factory=list)
    # Set when the sync stopped before processing the source's videos (unusable
    # hints, the video list could not be fetched, the source is gone). A short,
    # operator-facing reason: error codes and our own messages, never an
    # upstream error body. None when the sync ran to the end, even with
    # per-video or per-chapter errors.
    failure_reason: str | None = None
