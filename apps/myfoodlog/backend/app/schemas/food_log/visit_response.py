"""A visit as the API returns it (and as the export carries it)."""
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class VisitResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID
    place_id: uuid.UUID
    visited_at: datetime
    local_tz: str
    left_at: datetime | None
    reaction: str | None
    would_return: bool | None
    notes: str | None
    nudge_sent_at: datetime | None
    nudge_dismissed_at: datetime | None
    created_at: datetime
    updated_at: datetime
