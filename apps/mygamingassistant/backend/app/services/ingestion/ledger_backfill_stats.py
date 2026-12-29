"""What ``ingestion_ledger_backfill.backfill_ledger`` did."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class LedgerBackfillStats:
    videos_adopted: int = 0
    chapters_adopted: int = 0
    # Why each video that was left alone was: video id -> reason.
    skipped: dict[str, str] = field(default_factory=dict)

    def summary(self) -> str:
        return f"{self.videos_adopted} video(s) adopted ({self.chapters_adopted} chapter(s)), {len(self.skipped)} left alone"
