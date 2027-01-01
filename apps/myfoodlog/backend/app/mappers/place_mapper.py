"""Place rows to and from request and response shapes."""
import uuid

from app.core.food_log_constants import MANUAL_PLACE_COORDINATE_DECIMALS
from app.core.place_provider import PlaceProvider
from app.models.food_log.place import Place
from app.models.food_log.place_merge import PlaceMerge
from app.schemas.food_log.place_create_request import PlaceCreateRequest
from app.schemas.food_log.place_merge_response import PlaceMergeResponse
from app.schemas.food_log.place_response import PlaceResponse


def _stored_coordinate(request: PlaceCreateRequest, value: float | None) -> float | None:
    """An OpenStreetMap place keeps its element's own position; a typed-in place is rounded to about 11 m.

    A manual place is usually saved where the phone stands, so its exact fix would build a trail of the
    owner's movements; about 11 m still tells the restaurant apart.
    """
    if value is not None and request.provider is PlaceProvider.MANUAL:
        return round(value, MANUAL_PLACE_COORDINATE_DECIMALS)
    return value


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
        "lat": _stored_coordinate(request, request.lat),
        "lng": _stored_coordinate(request, request.lng),
    }


def to_response(place: Place) -> PlaceResponse:
    return PlaceResponse.model_validate(place)


def merge_to_response(merge: PlaceMerge) -> PlaceMergeResponse:
    return PlaceMergeResponse.model_validate(merge)
