"""A place found on OpenStreetMap, in our shape. Not saved until the owner confirms it with ``POST /places``."""
from pydantic import BaseModel


class PlaceCandidate(BaseModel):
    provider: str
    provider_ref: str
    name: str
    address: str | None
    cuisine: str | None
    lat: float
    lng: float
