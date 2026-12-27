from __future__ import annotations

import uuid

from pydantic import BaseModel, Field

from app.schemas.game.lineup_accept_body import LineupAcceptBody


class BulkAcceptBody(BaseModel):
    """Accept multiple pending lineups in one call."""
    lineup_ids: list[uuid.UUID] = Field(..., min_length=1)
    # Per-lineup overrides keyed by lineup_id string.
    patches: dict[str, LineupAcceptBody] = Field(default_factory=dict)
