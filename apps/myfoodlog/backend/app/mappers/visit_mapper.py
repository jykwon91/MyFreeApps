"""Visit rows to and from request and response shapes."""
import uuid

from app.models.food_log.visit import Visit
from app.schemas.food_log.dish_response import DishResponse
from app.schemas.food_log.media_response import MediaResponse
from app.schemas.food_log.visit_card_response import VisitCardResponse
from app.schemas.food_log.visit_create_request import VisitCreateRequest
from app.schemas.food_log.visit_response import VisitResponse


def new_visit_values(user_id: uuid.UUID, place_id: uuid.UUID, request: VisitCreateRequest) -> dict[str, object]:
    return {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "place_id": place_id,
        "client_id": request.client_id,
        "visited_at": request.visited_at,
        "local_tz": request.local_tz,
        "left_at": request.left_at,
        "reaction": request.reaction.value if request.reaction else None,
        "would_return": request.would_return,
        "notes": request.notes,
    }


def to_response(visit: Visit) -> VisitResponse:
    return VisitResponse.model_validate(visit)


def to_card(visit: Visit, *, place_name: str, dishes: list[DishResponse], media: list[MediaResponse]) -> VisitCardResponse:
    return VisitCardResponse(**to_response(visit).model_dump(), place_name=place_name, dishes=dishes, media=media)
