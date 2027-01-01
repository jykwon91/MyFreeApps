from __future__ import annotations

from pydantic import BaseModel

from app.schemas.game.lineup_read import LineupRead


class PendingLineupsResponse(BaseModel):
    items: list[LineupRead]
    total: int
    limit: int
    offset: int
