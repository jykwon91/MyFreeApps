"""One page of ``GET /visits``."""
from pydantic import BaseModel

from app.schemas.food_log.visit_response import VisitResponse


class VisitListPage(BaseModel):
    items: list[VisitResponse]
    has_more: bool
    # Pass back as ``cursor`` for the next page; null on the last page.
    next_cursor: str | None
