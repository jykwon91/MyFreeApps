"""A sync's counts, as the repositories store them (job columns, last_sync_stats keys)."""
from __future__ import annotations

from dataclasses import asdict, dataclass


@dataclass(frozen=True)
class SyncCounts:
    video_count: int
    chapter_count: int
    error_count: int
    # Listed entries YouTube marks unavailable (private, deleted, members-only):
    # left alone, neither processed nor an error.
    skipped_count: int
    # Chapters the sync gave up on for good (their last attempt failed): reset by an operator to retry.
    abandoned_count: int

    def as_dict(self) -> dict[str, int]:
        return asdict(self)
