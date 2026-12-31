"""Body of ``POST /places``: a place the owner confirmed, from a lookup result or typed in."""
import uuid

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.food_log_constants import (
    PLACE_ADDRESS_MAX_LENGTH,
    PLACE_CUISINE_MAX_LENGTH,
    PLACE_NAME_MAX_LENGTH,
    PLACE_PROVIDER_REF_MAX_LENGTH,
)
from app.core.place_provider import PlaceProvider
from app.schemas.food_log.line_text import LineText


class PlaceCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    # The phone's own id for the place, so a retried offline write is one row.
    client_id: uuid.UUID
    provider: PlaceProvider
    # The OpenStreetMap element (``node/123``); absent for a manual place, required otherwise.
    provider_ref: LineText | None = Field(default=None, min_length=1, max_length=PLACE_PROVIDER_REF_MAX_LENGTH)
    name: LineText = Field(min_length=1, max_length=PLACE_NAME_MAX_LENGTH)
    address: LineText | None = Field(default=None, max_length=PLACE_ADDRESS_MAX_LENGTH)
    cuisine: LineText | None = Field(default=None, max_length=PLACE_CUISINE_MAX_LENGTH)
    # A typed-in place saved with no fix has neither; an OpenStreetMap place always has both.
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def _ref_matches_provider(self) -> "PlaceCreateRequest":
        manual = self.provider is PlaceProvider.MANUAL
        if manual and self.provider_ref is not None:
            raise ValueError("a manual place has no provider_ref")
        if not manual and self.provider_ref is None:
            raise ValueError("an OpenStreetMap place needs its provider_ref")
        if (self.lat is None) != (self.lng is None):
            raise ValueError("lat and lng go together")
        if not manual and self.lat is None:
            raise ValueError("an OpenStreetMap place needs its position")
        return self
