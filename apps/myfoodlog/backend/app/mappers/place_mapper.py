"""Place rows to and from request and response shapes."""
import uuid

from app.models.food_log.place import Place
from app.models.food_log.place_merge import PlaceMerge
from app.schemas.food_log.place_create_request import PlaceCreateRequest
from app.schemas.food_log.place_merge_response import PlaceMergeResponse
from app.schemas.food_log.place_response import PlaceResponse


def new_place_values(user_id: uuid.UUID, request: PlaceCreateRequest) -> dict[str, object]:
    return {
        "id": uuid.uuid4(),
        "user_id": user_id,
        "client_id": request.client_id,
        "provider": request.provider.value,
        "provider_ref": request.provider_ref,
        "name": request.name,
        "address": request.address,
        "cuisine": request.cuisine,
        "lat": request.lat,
        "lng": request.lng,
    }


def to_response(place: Place) -> PlaceResponse:
    return PlaceResponse.model_validate(place)


def merge_to_response(merge: PlaceMerge) -> PlaceMergeResponse:
    return PlaceMergeResponse.model_validate(merge)
