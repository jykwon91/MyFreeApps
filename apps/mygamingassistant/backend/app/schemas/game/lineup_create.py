from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.game.lineup_schema_utils import validate_lineup_side


# Manual upload path (POST /api/lineups): every classification field is required
# and the lineup is created with status 'accepted'.
class LineupCreate(BaseModel):
    game_id: uuid.UUID
    map_id: uuid.UUID
    target_zone_id: uuid.UUID
    stand_zone_id: uuid.UUID
    side: str
    utility_type_id: uuid.UUID
    title: str = Field(..., min_length=1, max_length=255)
    notes: Optional[str] = None
    # Object keys in MinIO (not full URLs — service generates presigned read URLs)
    stand_screenshot_key: Optional[str] = None
    aim_screenshot_key: Optional[str] = None
    aim_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    aim_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    stand_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    stand_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    target_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    target_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    setup_seconds: Optional[int] = Field(None, ge=0)
    attribution_url: Optional[str] = None
    attribution_author: Optional[str] = None

    @field_validator("side")
    @classmethod
    def validate_side(cls, v: str) -> str:
        return validate_lineup_side(v)
