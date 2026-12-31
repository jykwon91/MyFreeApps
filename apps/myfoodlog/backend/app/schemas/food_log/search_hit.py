"""One dish found by ``GET /search``, with the place and the day it was eaten."""
import uuid
from datetime import datetime

from pydantic import BaseModel


class SearchHit(BaseModel):
    dish_id: uuid.UUID
    dish_name: str
    dish_reaction: str | None
    visit_id: uuid.UUID
    visited_at: datetime
    visit_reaction: str | None
    place_id: uuid.UUID
    place_name: str
