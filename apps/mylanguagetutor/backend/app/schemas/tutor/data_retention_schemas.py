"""Pydantic schema for how long the app keeps learners' data."""
from __future__ import annotations

from pydantic import BaseModel


class DataRetentionResponse(BaseModel):
    """Days a practice session may sit idle before its transcript is deleted
    (``LTUTOR_TRANSCRIPT_RETENTION_DAYS``)."""

    transcript_retention_days: int
