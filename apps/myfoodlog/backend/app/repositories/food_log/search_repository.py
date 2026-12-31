"""Full-text search over what the user ate: dish names, visit notes and place names.

Three branches, each filtering on its own generated tsvector column so each uses its own GIN index, joined by
``UNION`` (which also removes a dish or visit that matched by more than one route). Each branch yields
``(visit_id, dish_id)``: a dish whose name matches; every dish of a visit whose notes match, or the visit alone
when it has none; every dish of each visit at a place whose name matches, or the visit alone. The result rows
are dishes where there is a dish, and visit-level hits (``dish_id`` null) otherwise.
"""
import uuid

from sqlalchemy import func, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.food_log_constants import SEARCH_TEXT_CONFIG
from app.core.page_cursor import PageCursor
from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.visit import Visit


async def search(
    db: AsyncSession, user_id: uuid.UUID, *, query: str, reaction: str | None, cursor: PageCursor | None, limit: int,
) -> list[tuple[Visit, Place, Dish | None]]:
    """Hits for ``query``, newest visit first; a hit is a dish (with its visit and place) or, for a visit with no dish, the visit.

    ``websearch_to_tsquery`` accepts any text a person types (quotes, ``or``, ``-word``) without a syntax
    error, and the ``english`` configuration matches word forms (``pancake`` finds ``pancakes``). A reaction
    filter keeps hits whose dish reaction, or for a dish with none the visit's, is that reaction. The cursor is
    ``(visited_at, dish id or visit id)``.
    """
    tsquery = func.websearch_to_tsquery(SEARCH_TEXT_CONFIG, query)
    by_dish_name = select(Dish.visit_id.label("visit_id"), Dish.id.label("dish_id")).where(
        Dish.user_id == user_id, Dish.search.op("@@")(tsquery),
    )
    by_notes = (
        select(Visit.id.label("visit_id"), Dish.id.label("dish_id"))
        .select_from(Visit)
        .outerjoin(Dish, (Dish.visit_id == Visit.id) & (Dish.user_id == Visit.user_id))
        .where(Visit.user_id == user_id, Visit.search.op("@@")(tsquery))
    )
    by_place_name = (
        select(Visit.id.label("visit_id"), Dish.id.label("dish_id"))
        .select_from(Place)
        .join(Visit, (Visit.place_id == Place.id) & (Visit.user_id == Place.user_id))
        .outerjoin(Dish, (Dish.visit_id == Visit.id) & (Dish.user_id == Visit.user_id))
        .where(Place.user_id == user_id, Place.search.op("@@")(tsquery))
    )
    hits = by_dish_name.union(by_notes, by_place_name).subquery("hits")
    key = func.coalesce(Dish.id, Visit.id)
    stmt = (
        select(Visit, Place, Dish)
        .select_from(hits)
        .join(Visit, (Visit.id == hits.c.visit_id) & (Visit.user_id == user_id))
        .join(Place, (Place.id == Visit.place_id) & (Place.user_id == Visit.user_id))
        .outerjoin(Dish, (Dish.id == hits.c.dish_id) & (Dish.user_id == user_id))
    )
    if reaction is not None:
        stmt = stmt.where(func.coalesce(Dish.reaction, Visit.reaction) == reaction)
    if cursor is not None:
        stmt = stmt.where(tuple_(Visit.visited_at, key) < tuple_(cursor.moment, cursor.id))
    result = await db.execute(stmt.order_by(Visit.visited_at.desc(), key.desc()).limit(limit))
    return [(visit, place, dish) for visit, place, dish in result.all()]
