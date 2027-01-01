"""Search rows to response shapes."""
import uuid

from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.visit import Visit
from app.schemas.food_log.search_hit import SearchHit


def to_hit(visit: Visit, place: Place, dish: Dish | None) -> SearchHit:
    return SearchHit(
        dish_id=dish.id if dish else None,
        dish_name=dish.name if dish else None,
        dish_reaction=dish.reaction if dish else None,
        visit_id=visit.id,
        visited_at=visit.visited_at,
        visit_reaction=visit.reaction,
        place_id=place.id,
        place_name=place.name,
    )


def cursor_key(visit: Visit, dish: Dish | None) -> uuid.UUID:
    """The id a page's last hit is ordered by: its dish, or its visit when it has no dish."""
    return dish.id if dish else visit.id
