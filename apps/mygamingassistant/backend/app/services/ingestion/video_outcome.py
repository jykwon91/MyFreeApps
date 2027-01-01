"""How one new video of a sync ended (``ingestion_orchestrator._process_video``)."""
from __future__ import annotations

from enum import Enum


class VideoOutcome(Enum):
    # Looked at to the end: lineups made, or deliberately none (no chapters,
    # every chapter filtered). Per-chapter errors still count as handled.
    HANDLED = "handled"
    # Could not be looked at: its details or its download failed.
    FAILED = "failed"
