"""What ``ingestion_ledger.run_claimed`` reports about one chapter."""
from __future__ import annotations

from dataclasses import dataclass

from app.services.ingestion.chapter_outcome import ChapterOutcome


@dataclass(frozen=True)
class ChapterRun:
    outcome: ChapterOutcome
    # This run used the chapter's last attempt, so no sync will try it again (until an operator resets it).
    abandoned: bool = False
