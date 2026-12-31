"""Dish rows to and from request and response shapes."""
import uuid

from app.core.dish_source import DishSource
from app.models.food_log.dish import Dish
from app.schemas.food_log.dish_create_request import DishCreateRequest
from app.schemas.food_log.dish_response import DishResponse


def new_dish_values(user_id: uuid.UUID, request: DishCreateRequest) -> dict[str, object]:
    return {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "visit_id": request.visit_id,
        "client_id": request.client_id,
        "name": request.name,
        "reaction": request.reaction.value if request.reaction else None,
        "order_again": request.order_again,
        "source": DishSource.MANUAL.value,
    }


def to_response(dish: Dish) -> DishResponse:
    return DishResponse.model_validate(dish)
