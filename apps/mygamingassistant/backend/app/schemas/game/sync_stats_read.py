"""A sync job's counts (the keys of ``config_json.last_sync_stats`` too)."""
from __future__ import annotations

from pydantic import BaseModel, Field


class SyncStatsRead(BaseModel):
    video_count: int = Field(ge=0)
    chapter_count: int = Field(ge=0)
    error_count: int = Field(ge=0)
    skipped_count: int = Field(ge=0)
    abandoned_count: int = Field(ge=0)
