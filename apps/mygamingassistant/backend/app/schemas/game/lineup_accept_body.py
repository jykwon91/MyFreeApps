from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.game.lineup_schema_utils import validate_optional_lineup_side


class LineupAcceptBody(BaseModel):
    """Optional overrides when accepting a pending lineup.

    All fields optional — omit to accept the current suggested values as-is.
    The accepted lineup must satisfy the CHECK constraint (all four classification
    fields non-null after merging suggestions + overrides).
    """
    game_id: Optional[uuid.UUID] = None
    map_id: Optional[uuid.UUID] = None
    target_zone_id: Optional[uuid.UUID] = None
    stand_zone_id: Optional[uuid.UUID] = None
    side: Optional[str] = None
    utility_type_id: Optional[uuid.UUID] = None
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    notes: Optional[str] = None
    aim_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    aim_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    stand_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    stand_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    target_anchor_x: Optional[float] = Field(None, ge=0.0, le=1.0)
    target_anchor_y: Optional[float] = Field(None, ge=0.0, le=1.0)
    setup_seconds: Optional[int] = Field(None, ge=0)

    @field_validator("side")
    @classmethod
    def validate_side(cls, v: Optional[str]) -> Optional[str]:
        return validate_optional_lineup_side(v)
