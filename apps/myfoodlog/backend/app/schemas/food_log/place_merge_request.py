"""Body of ``POST /places/{id}/merge``: the place that survives; the path's place is merged into it."""
import uuid

from pydantic import BaseModel, ConfigDict


class PlaceMergeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    into_place_id: uuid.UUID
