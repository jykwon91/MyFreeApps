"""A sync's counts: the keys of ``config_json.last_sync_stats``, and a sync job's."""
from __future__ import annotations

from pydantic import BaseModel, Field


class SyncStatsRead(BaseModel):
    video_count: int = Field(ge=0)
    chapter_count: int = Field(ge=0)
    error_count: int = Field(ge=0)
