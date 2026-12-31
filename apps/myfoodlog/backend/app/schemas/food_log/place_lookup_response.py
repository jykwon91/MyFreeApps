"""The result of ``GET /places/nearby`` and ``GET /places/search``."""
from pydantic import BaseModel

from app.schemas.food_log.place_candidate import PlaceCandidate


class PlaceLookupResponse(BaseModel):
    items: list[PlaceCandidate]
    # What OpenStreetMap's licence asks every screen showing its data to say.
    attribution: str
