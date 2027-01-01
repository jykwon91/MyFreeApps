"""One page of ``GET /search``."""
from pydantic import BaseModel

from app.schemas.food_log.search_hit import SearchHit


class SearchPage(BaseModel):
    items: list[SearchHit]
    has_more: bool
    next_cursor: str | None
