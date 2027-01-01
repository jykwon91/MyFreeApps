"""One page of ``GET /places``."""
from pydantic import BaseModel

from app.schemas.food_log.place_response import PlaceResponse


class PlaceListPage(BaseModel):
    items: list[PlaceResponse]
    has_more: bool
    # Pass back as ``cursor`` for the next page; null on the last page.
    next_cursor: str | None
