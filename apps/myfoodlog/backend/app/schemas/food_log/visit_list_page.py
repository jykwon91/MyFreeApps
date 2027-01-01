"""One page of ``GET /visits``."""
from pydantic import BaseModel

from app.schemas.food_log.visit_card_response import VisitCardResponse


class VisitListPage(BaseModel):
    items: list[VisitCardResponse]
    has_more: bool
    # Pass back as ``cursor`` for the next page; null on the last page.
    next_cursor: str | None
