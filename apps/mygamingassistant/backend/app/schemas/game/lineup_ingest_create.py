from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, Field


# Ingestion pipeline path: created with status 'pending_review'. Classification
# fields are optional (the classifier fills them later), and so are game_id / map_id.
class LineupIngestCreate(BaseModel):
    source_id: uuid.UUID
    title: str = Field(..., min_length=1, max_length=255)
    youtube_video_id: Optional[str] = Field(None, max_length=20)
    chapter_start_seconds: Optional[int] = Field(None, ge=0)
    chapter_title: Optional[str] = Field(None, max_length=500)
    stand_screenshot_url: Optional[str] = Field(None, max_length=500)
    aim_screenshot_url: Optional[str] = Field(None, max_length=500)
    attribution_url: Optional[str] = Field(None, max_length=500)
    attribution_author: Optional[str] = Field(None, max_length=200)
    # game_id / map_id left null until classifier runs (PR 5)
    game_id: Optional[uuid.UUID] = None
    map_id: Optional[uuid.UUID] = None
