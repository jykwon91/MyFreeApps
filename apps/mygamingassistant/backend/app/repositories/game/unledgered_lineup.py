"""One lineup of a video that has lineups but no ``ingestion_video`` row."""
from __future__ import annotations

import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class UnledgeredLineup:
    id: uuid.UUID
    chapter_start_seconds: int | None
    # Made by a source's sync (``source_id`` set); a hand-made batch or the pack import leaves it null.
    source_synced: bool
    # Both frames are still at their ``pending/`` ingest keys: nobody replaced them by hand.
    untouched: bool
