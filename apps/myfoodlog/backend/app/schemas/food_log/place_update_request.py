"""Body of ``PATCH /places/{id}``: only the fields sent change."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.food_log_constants import PLACE_ADDRESS_MAX_LENGTH, PLACE_CUISINE_MAX_LENGTH, PLACE_NAME_MAX_LENGTH
from app.core.place_list_state import PlaceListState
from app.schemas.food_log.line_text import LineText


class PlaceUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: LineText | None = Field(default=None, min_length=1, max_length=PLACE_NAME_MAX_LENGTH)
    address: LineText | None = Field(default=None, max_length=PLACE_ADDRESS_MAX_LENGTH)
    cuisine: LineText | None = Field(default=None, max_length=PLACE_CUISINE_MAX_LENGTH)
    # Sent as null, takes the place off the go-back / skip list.
    list_state: PlaceListState | None = None
    never_nudge: bool | None = None
