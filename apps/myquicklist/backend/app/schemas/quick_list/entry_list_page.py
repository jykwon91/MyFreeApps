"""One page of ``GET /entries``."""
from pydantic import BaseModel

from app.schemas.quick_list.entry_response import EntryResponse


class EntryListPage(BaseModel):
    items: list[EntryResponse]
    has_more: bool
    # Pass back as ``cursor`` for the next page; null on the last page.
    next_cursor: str | None
