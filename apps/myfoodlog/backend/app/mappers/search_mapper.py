"""Search rows to response shapes."""
from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.visit import Visit
from app.schemas.food_log.search_hit import SearchHit


def to_hit(dish: Dish, visit: Visit, place: Place) -> SearchHit:
    return SearchHit(
        dish_id=dish.id,
        dish_name=dish.name,
        dish_reaction=dish.reaction,
        visit_id=visit.id,
        visited_at=visit.visited_at,
        visit_reaction=visit.reaction,
        place_id=place.id,
        place_name=place.name,
    )
