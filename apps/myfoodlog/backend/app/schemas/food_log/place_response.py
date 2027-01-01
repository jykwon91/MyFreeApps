"""A place as the API returns it (and as the export carries it)."""
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class PlaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    client_id: uuid.UUID
    provider: str
    provider_ref: str | None
    name: str
    address: str | None
    cuisine: str | None
    lat: float | None
    lng: float | None
    list_state: str | None
    never_nudge: bool
    created_at: datetime
    updated_at: datetime
