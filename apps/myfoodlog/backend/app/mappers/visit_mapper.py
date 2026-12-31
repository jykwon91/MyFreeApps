"""Visit rows to and from request and response shapes."""
import uuid

from app.models.food_log.visit import Visit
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
