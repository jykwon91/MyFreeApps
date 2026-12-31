"""One hit of ``GET /search``: a dish with its visit and place, or a visit with no dish.

``dish_id``, ``dish_name`` and ``dish_reaction`` are null for a visit-level hit: the visit matched by its notes
or its place's name and has no dish to show.
"""
import uuid
from datetime import datetime

from pydantic import BaseModel


class SearchHit(BaseModel):
    dish_id: uuid.UUID | None
    dish_name: str | None
    dish_reaction: str | None
    visit_id: uuid.UUID
    visited_at: datetime
    visit_reaction: str | None
    place_id: uuid.UUID
    place_name: str
