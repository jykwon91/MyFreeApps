"""A sync's claim on one ``ingestion_chapter`` row."""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime


@dataclass
class ChapterClaim:
    """The claimed row, the ``claimed_at`` this sync wrote (its fencing token) and its attempt number.

    Mutable on purpose: renewing the lease moves ``claimed_at`` on the one
    object every step of the chapter holds."""

    chapter_id: uuid.UUID
    claimed_at: datetime
    attempt: int
