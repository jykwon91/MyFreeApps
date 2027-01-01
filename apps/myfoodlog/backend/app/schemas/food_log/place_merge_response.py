"""A merged-away place and the place it now resolves to (and the export's ``place_merges`` rows)."""
import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class PlaceMergeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    from_place_id: uuid.UUID
    from_client_id: uuid.UUID
    from_provider: str
    from_provider_ref: str | None
    into_place_id: uuid.UUID
    created_at: datetime
