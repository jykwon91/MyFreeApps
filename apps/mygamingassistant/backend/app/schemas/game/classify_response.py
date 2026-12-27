from __future__ import annotations

import uuid
from typing import Optional

from pydantic import BaseModel, Field


class ClassifyResponse(BaseModel):
    """Returned by POST /lineups/{id}/classify — the new suggested values."""
    lineup_id: uuid.UUID
    success: bool
    suggested_game_id: Optional[uuid.UUID] = None
    suggested_map_id: Optional[uuid.UUID] = None
    suggested_target_zone_id: Optional[uuid.UUID] = None
    suggested_stand_zone_id: Optional[uuid.UUID] = None
    suggested_side: Optional[str] = None
    suggested_utility_type_id: Optional[uuid.UUID] = None
    aim_anchor_x: Optional[float] = None
    aim_anchor_y: Optional[float] = None
    confidence: Optional[float] = None
    reasoning: str = ""
    # error_codes carries Anthropic API error types on a FAILED call AND, on a
    # successful call, the structured slug/cross-game failure codes (mirrored
    # from classification_failures) so existing consumers keep working.
    error_codes: list[str] = Field(default_factory=list)
    # Structured, machine-readable per-field classification failures emitted
    # even when the call succeeded — e.g. an advertised zone slug that did not
    # resolve for the classified game, or a cross-game-rejected map. Lets the
    # operator/UI show "zone slug 'X' unresolved for game cs2" instead of
    # parsing the reasoning prose (rules/check-third-party-error-codes.md).
    classification_failures: list[str] = Field(default_factory=list)
    # How many returned slugs did not resolve against the game-scoped reference
    # data (their fields are null). Non-zero means the model answered outside
    # what it was offered.
    unresolved_slug_count: int = 0
