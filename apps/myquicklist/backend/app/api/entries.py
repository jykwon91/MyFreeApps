"""Captured notes. Every route needs the signed-in user (router-level dependency).

    POST   /entries                    capture (idempotent on client_id; 201 new, 200 replay)
    GET    /entries                    newest first; ?list_id= &done= &q= &cursor= &limit=
    PATCH  /entries/{id}               edit text, toggle done, set consume_tag, move list
    DELETE /entries/{id}
    POST   /entries/{id}/categorize    retry sorting an entry left in Unsorted

Another user's entry is a 404, never a 403, so ids don't leak.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.core.auth import current_active_user
from app.core.invalid_entry_cursor_error import InvalidEntryCursorError
from app.core.list_not_found_error import ListNotFoundError
from app.core.quick_list_constants import (
    DEFAULT_ENTRY_PAGE_SIZE,
    MAX_ENTRY_CURSOR_LENGTH,
    MAX_ENTRY_PAGE_SIZE,
    SEARCH_QUERY_MAX_LENGTH,
)
from app.core.consume_tag_not_allowed_error import ConsumeTagNotAllowedError
from app.core.rate_limit import (
    check_capture_rate_limit,
    check_entry_write_rate_limit,
    check_manual_categorize_rate_limit,
    check_read_rate_limit,
)
from app.models.user.user import User
from app.schemas.quick_list.entry_create_request import EntryCreateRequest
from app.schemas.quick_list.entry_list_page import EntryListPage
from app.schemas.quick_list.entry_response import EntryResponse
from app.schemas.quick_list.entry_update_request import EntryUpdateRequest
from app.services.quick_list import entry_service

router = APIRouter(prefix="/entries", tags=["entries"], dependencies=[Depends(current_active_user)])

_ENTRY_NOT_FOUND = "Entry not found"


@router.post(
    "",
    response_model=EntryResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_capture_rate_limit)],
)
async def capture_entry(
    body: EntryCreateRequest,
    response: Response,
    user: User = Depends(current_active_user),
) -> EntryResponse:
    entry, created = await entry_service.capture(user.id, body)
    if not created:
        response.status_code = status.HTTP_200_OK
    return entry


@router.get("", response_model=EntryListPage, dependencies=[Depends(check_read_rate_limit)])
async def list_entries(
    user: User = Depends(current_active_user),
    list_id: uuid.UUID | None = Query(default=None),
    done: bool | None = Query(default=None),
    q: str | None = Query(default=None, max_length=SEARCH_QUERY_MAX_LENGTH, description="Text search"),
    cursor: str | None = Query(
        default=None, max_length=MAX_ENTRY_CURSOR_LENGTH, description="The previous page's next_cursor",
    ),
    limit: int = Query(default=DEFAULT_ENTRY_PAGE_SIZE, ge=1, le=MAX_ENTRY_PAGE_SIZE),
) -> EntryListPage:
    search = q.strip() if q else None
    try:
        return await entry_service.list_entries(
            user.id, list_id=list_id, done=done, search=search, cursor=cursor, limit=limit,
        )
    except InvalidEntryCursorError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch(
    "/{entry_id}", response_model=EntryResponse, dependencies=[Depends(check_entry_write_rate_limit)],
)
async def update_entry(
    entry_id: uuid.UUID,
    body: EntryUpdateRequest,
    user: User = Depends(current_active_user),
) -> EntryResponse:
    try:
        entry = await entry_service.update_entry(user.id, entry_id, body)
    except ListNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ConsumeTagNotAllowedError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if entry is None:
        raise HTTPException(status_code=404, detail=_ENTRY_NOT_FOUND)
    return entry


@router.delete(
    "/{entry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(check_entry_write_rate_limit)],
)
async def delete_entry(entry_id: uuid.UUID, user: User = Depends(current_active_user)) -> Response:
    if not await entry_service.delete_entry(user.id, entry_id):
        raise HTTPException(status_code=404, detail=_ENTRY_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{entry_id}/categorize",
    response_model=EntryResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(check_manual_categorize_rate_limit)],
)
async def categorize_entry(entry_id: uuid.UUID, user: User = Depends(current_active_user)) -> EntryResponse:
    entry = await entry_service.request_categorization(user.id, entry_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=_ENTRY_NOT_FOUND)
    return entry
