"""Visits: one meal at a place. Every route needs the signed-in user (router-level dependency).

    POST   /visits                 save a visit (idempotent on client_id; 201 new, 200 replay)
    GET    /visits                 newest first, each with its place name, dishes and photos; ?place_id= &cursor= &limit=
    GET    /visits/{id}
    PATCH  /visits/{id}            times, reaction, would_return (sets the place's go-back / skip state), notes
    DELETE /visits/{id}            with its dishes and photos

A visit stores the confirmed place and the times only; the device's position is never sent or kept.
Another user's visit is a 404, never a 403.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from platform_shared.core.storage import StorageClient

from app.api.record_deleted_http_error import record_deleted_http_error
from app.core.auth import current_active_user
from app.core.food_log_constants import DEFAULT_PAGE_SIZE, MAX_CURSOR_LENGTH, MAX_PAGE_SIZE
from app.core.invalid_cursor_error import InvalidCursorError
from app.core.invalid_visit_times_error import InvalidVisitTimesError
from app.core.place_not_found_error import PlaceNotFoundError
from app.core.record_deleted_error import RecordDeletedError
from app.core.rate_limit import check_read_rate_limit, check_write_rate_limit
from app.core.storage import get_storage
from app.core.visit_not_found_error import VisitNotFoundError
from app.models.user.user import User
from app.schemas.food_log.visit_create_request import VisitCreateRequest
from app.schemas.food_log.visit_list_page import VisitListPage
from app.schemas.food_log.visit_response import VisitResponse
from app.schemas.food_log.visit_update_request import VisitUpdateRequest
from app.services.food_log import visit_service

router = APIRouter(prefix="/visits", tags=["visits"], dependencies=[Depends(current_active_user)])

_NOT_FOUND = "Visit not found"
_PLACE_NOT_FOUND = "Place not found"


@router.post(
    "", response_model=VisitResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(check_write_rate_limit)],
)
async def create_visit(
    body: VisitCreateRequest, response: Response, user: User = Depends(current_active_user),
) -> VisitResponse:
    try:
        visit, created = await visit_service.create(user.id, body)
    except PlaceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_PLACE_NOT_FOUND) from exc
    except RecordDeletedError as exc:
        raise record_deleted_http_error("visit") from exc
    if not created:
        response.status_code = status.HTTP_200_OK
    return visit


@router.get("", response_model=VisitListPage, dependencies=[Depends(check_read_rate_limit)])
async def list_visits(
    user: User = Depends(current_active_user),
    place_id: uuid.UUID | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=MAX_CURSOR_LENGTH),
    limit: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
    storage: StorageClient = Depends(get_storage),
) -> VisitListPage:
    try:
        return await visit_service.list_visits(user.id, place_id=place_id, cursor=cursor, limit=limit, storage=storage)
    except InvalidCursorError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/{visit_id}", response_model=VisitResponse, dependencies=[Depends(check_read_rate_limit)])
async def get_visit(visit_id: uuid.UUID, user: User = Depends(current_active_user)) -> VisitResponse:
    try:
        return await visit_service.get(user.id, visit_id)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc


@router.patch("/{visit_id}", response_model=VisitResponse, dependencies=[Depends(check_write_rate_limit)])
async def update_visit(
    visit_id: uuid.UUID, body: VisitUpdateRequest, user: User = Depends(current_active_user),
) -> VisitResponse:
    try:
        return await visit_service.update(user.id, visit_id, body)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc
    except InvalidVisitTimesError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="left_at can't be before visited_at") from exc


@router.delete("/{visit_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(check_write_rate_limit)])
async def delete_visit(
    visit_id: uuid.UUID, user: User = Depends(current_active_user), storage: StorageClient = Depends(get_storage),
) -> None:
    try:
        await visit_service.delete(user.id, visit_id, storage)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc
