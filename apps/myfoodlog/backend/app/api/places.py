"""Places the owner ate at. Every route needs the signed-in user (router-level dependency).

    POST   /places                 save a confirmed place (idempotent on client_id; 201 new, 200 replay)
    GET    /places                 newest first; ?list_state=go_back|skip &cursor= &limit=  (the go-back / skip list)
    GET    /places/nearby          eating places near a point, from OpenStreetMap (nothing is saved)
    GET    /places/search          typed place search, from OpenStreetMap (nothing is saved)
    GET    /places/{id}
    PATCH  /places/{id}
    DELETE /places/{id}            with its visits, dishes and photos
    POST   /places/{id}/merge      merge this place into another place

Another user's place is a 404, never a 403, so ids don't leak. Lookups spend the user's daily ``places`` cap.
"""
import uuid

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from platform_shared.core.storage import StorageClient

from app.api.record_deleted_http_error import record_deleted_http_error
from app.core.auth import current_active_user
from app.core.daily_cap_reached_error import DailyCapReachedError
from app.core.food_log_constants import (
    DEFAULT_NEARBY_RADIUS_METERS,
    DEFAULT_PAGE_SIZE,
    MAX_CURSOR_LENGTH,
    MAX_NEARBY_RADIUS_METERS,
    MAX_PAGE_SIZE,
    MIN_NEARBY_RADIUS_METERS,
    PLACE_NAME_MAX_LENGTH,
)
from app.core.invalid_cursor_error import InvalidCursorError
from app.core.record_deleted_error import RecordDeletedError
from app.core.place_list_state import PlaceListState
from app.core.place_not_found_error import PlaceNotFoundError
from app.core.rate_limit import check_lookup_rate_limit, check_read_rate_limit, check_write_rate_limit
from app.core.same_place_merge_error import SamePlaceMergeError
from app.core.storage import get_storage
from app.models.user.user import User
from app.schemas.food_log.place_create_request import PlaceCreateRequest
from app.schemas.food_log.place_list_page import PlaceListPage
from app.schemas.food_log.place_lookup_response import PlaceLookupResponse
from app.schemas.food_log.place_merge_request import PlaceMergeRequest
from app.schemas.food_log.place_response import PlaceResponse
from app.schemas.food_log.place_update_request import PlaceUpdateRequest
from app.services.food_log import place_lookup_service, place_service
from app.services.osm.osm_http_client import get_osm_http
from app.services.osm.osm_lookup_error import OsmLookupError

router = APIRouter(prefix="/places", tags=["places"], dependencies=[Depends(current_active_user)])

_NOT_FOUND = "Place not found"
_DAILY_CAP = "Daily place lookup limit reached"
_LOOKUP_FAILED = "Place lookup is unavailable right now"


def _lookup_failure(exc: OsmLookupError) -> HTTPException:
    code = status.HTTP_504_GATEWAY_TIMEOUT if exc.code == "timeout" else status.HTTP_502_BAD_GATEWAY
    return HTTPException(status_code=code, detail=_LOOKUP_FAILED)


@router.post(
    "", response_model=PlaceResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(check_write_rate_limit)],
)
async def create_place(
    body: PlaceCreateRequest, response: Response, user: User = Depends(current_active_user),
) -> PlaceResponse:
    try:
        place, created = await place_service.create(user.id, body)
    except RecordDeletedError as exc:
        raise record_deleted_http_error("place") from exc
    if not created:
        response.status_code = status.HTTP_200_OK
    return place


@router.get("", response_model=PlaceListPage, dependencies=[Depends(check_read_rate_limit)])
async def list_places(
    user: User = Depends(current_active_user),
    list_state: PlaceListState | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=MAX_CURSOR_LENGTH),
    limit: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
) -> PlaceListPage:
    try:
        return await place_service.list_places(
            user.id, list_state=list_state.value if list_state else None, cursor=cursor, limit=limit,
        )
    except InvalidCursorError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/nearby", response_model=PlaceLookupResponse, dependencies=[Depends(check_lookup_rate_limit)])
async def nearby_places(
    user: User = Depends(current_active_user),
    http: httpx.AsyncClient = Depends(get_osm_http),
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radius: int = Query(default=DEFAULT_NEARBY_RADIUS_METERS, ge=MIN_NEARBY_RADIUS_METERS, le=MAX_NEARBY_RADIUS_METERS),
) -> PlaceLookupResponse:
    try:
        return await place_lookup_service.nearby(user.id, http, lat, lng, radius)
    except DailyCapReachedError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=_DAILY_CAP) from exc
    except OsmLookupError as exc:
        raise _lookup_failure(exc) from exc


@router.get("/search", response_model=PlaceLookupResponse, dependencies=[Depends(check_lookup_rate_limit)])
async def search_places(
    user: User = Depends(current_active_user),
    http: httpx.AsyncClient = Depends(get_osm_http),
    q: str = Query(min_length=2, max_length=PLACE_NAME_MAX_LENGTH),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
) -> PlaceLookupResponse:
    try:
        return await place_lookup_service.search(user.id, http, q.strip(), lat, lng)
    except DailyCapReachedError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=_DAILY_CAP) from exc
    except OsmLookupError as exc:
        raise _lookup_failure(exc) from exc


@router.get("/{place_id}", response_model=PlaceResponse, dependencies=[Depends(check_read_rate_limit)])
async def get_place(place_id: uuid.UUID, user: User = Depends(current_active_user)) -> PlaceResponse:
    try:
        return await place_service.get(user.id, place_id)
    except PlaceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc


@router.patch("/{place_id}", response_model=PlaceResponse, dependencies=[Depends(check_write_rate_limit)])
async def update_place(
    place_id: uuid.UUID, body: PlaceUpdateRequest, user: User = Depends(current_active_user),
) -> PlaceResponse:
    try:
        return await place_service.update(user.id, place_id, body)
    except PlaceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc


@router.delete("/{place_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(check_write_rate_limit)])
async def delete_place(
    place_id: uuid.UUID, user: User = Depends(current_active_user), storage: StorageClient = Depends(get_storage),
) -> None:
    try:
        await place_service.delete(user.id, place_id, storage)
    except PlaceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc


@router.post("/{place_id}/merge", response_model=PlaceResponse, dependencies=[Depends(check_write_rate_limit)])
async def merge_place(
    place_id: uuid.UUID, body: PlaceMergeRequest, user: User = Depends(current_active_user),
) -> PlaceResponse:
    """Merge this place into ``into_place_id``: its visits move there and the surviving place is returned."""
    try:
        return await place_service.merge(user.id, place_id, body.into_place_id)
    except PlaceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc
    except SamePlaceMergeError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="A place can't merge into itself") from exc
