"""Pydantic schema for what the app tells learners about how long it keeps their data."""
from __future__ import annotations

from pydantic import BaseModel


class PrivacyResponse(BaseModel):
    """Days a practice session may sit idle before its transcript is deleted
    (``LTUTOR_TRANSCRIPT_RETENTION_DAYS``)."""

    transcript_retention_days: int
