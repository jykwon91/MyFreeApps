"""What ``ingestion_ledger_backfill.backfill_ledger`` did."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class LedgerBackfillStats:
    # The videos adopted (or, in a dry run, that would be), in the order they were looked at.
    adopted: list[str] = field(default_factory=list)
    chapters_adopted: int = 0
    # Why each video that was left alone was: video id -> reason.
    skipped: dict[str, str] = field(default_factory=dict)

    @property
    def videos_adopted(self) -> int:
        return len(self.adopted)

    def summary(self) -> str:
        return f"{self.videos_adopted} video(s) adopted ({self.chapters_adopted} chapter(s)), {len(self.skipped)} left alone"
