"""How one chapter of a sync ended (``ingestion_ledger.run_claimed``)."""
from __future__ import annotations

from enum import Enum


class ChapterOutcome(Enum):
    # A pending_review lineup was made.
    LINEUP = "lineup"
    # Judged not a lineup: no row, by design, and final.
    SKIPPED = "skipped"
    # The classifier call failed: no row now, retried next sync. Counted like
    # SKIPPED (a handled chapter, not an error).
    UNJUDGED = "unjudged"
    # ffmpeg, storage or the database failed; the next sync retries it.
    FAILED = "failed"
    # Done already, or another sync holds it (two sources listing one video),
    # or took it over while this sync worked on it.
    TAKEN = "taken"
