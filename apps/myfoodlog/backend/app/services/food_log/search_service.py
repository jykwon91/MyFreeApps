"""Search what the user ate: dishes whose name matches, and visits whose notes or place name match."""
import uuid

from app.core.page_cursor import PageCursor
from app.db.session import unit_of_work
from app.mappers import search_mapper
from app.repositories.food_log import search_repository
from app.schemas.food_log.search_page import SearchPage


async def search(user_id: uuid.UUID, *, query: str, reaction: str | None, cursor: str | None, limit: int) -> SearchPage:
    """One page of hits, newest visit first. Raises ``InvalidCursorError`` on a cursor we didn't issue."""
    after = PageCursor.decode(cursor) if cursor else None
    async with unit_of_work() as db:
        rows = await search_repository.search(db, user_id, query=query, reaction=reaction, cursor=after, limit=limit + 1)
    page = rows[:limit]
    has_more = len(rows) > limit
    next_cursor = PageCursor(moment=page[-1][0].visited_at, id=search_mapper.cursor_key(page[-1][0], page[-1][2])).encode() if has_more else None
    return SearchPage(items=[search_mapper.to_hit(*row) for row in page], has_more=has_more, next_cursor=next_cursor)
