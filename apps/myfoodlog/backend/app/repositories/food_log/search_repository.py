"""Full-text search over what the user ate: dish names, visit notes and place names."""
import uuid

from sqlalchemy import func, or_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.page_cursor import PageCursor
from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.visit import Visit

_CONFIG = "simple"


async def search_dishes(
    db: AsyncSession, user_id: uuid.UUID, *, query: str, reaction: str | None, cursor: PageCursor | None, limit: int,
) -> list[tuple[Dish, Visit, Place]]:
    """Dishes whose name, visit notes or place name match ``query``, newest visit first.

    ``websearch_to_tsquery`` accepts any text a person types (quotes, ``or``, ``-word``) without a syntax
    error. A reaction filter keeps dishes with that reaction, or, for a dish with none, visits that had it.
    """
    tsquery = func.websearch_to_tsquery(_CONFIG, query)
    stmt = (
        select(Dish, Visit, Place)
        .join(Visit, (Visit.id == Dish.visit_id) & (Visit.user_id == Dish.user_id))
        .join(Place, (Place.id == Visit.place_id) & (Place.user_id == Visit.user_id))
        .where(
            Dish.user_id == user_id,
            or_(
                Dish.search.op("@@")(tsquery),
                Visit.search.op("@@")(tsquery),
                func.to_tsvector(_CONFIG, Place.name).op("@@")(tsquery),
            ),
        )
    )
    if reaction is not None:
        stmt = stmt.where(func.coalesce(Dish.reaction, Visit.reaction) == reaction)
    if cursor is not None:
        stmt = stmt.where(tuple_(Visit.visited_at, Dish.id) < tuple_(cursor.moment, cursor.id))
    result = await db.execute(stmt.order_by(Visit.visited_at.desc(), Dish.id.desc()).limit(limit))
    return [(dish, visit, place) for dish, visit, place in result.all()]
