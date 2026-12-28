"""The lists entries are sorted into. Every route needs the signed-in user.

    GET   /lists          the user's lists (seeds Unsorted + the starter lists on first use)
    POST  /lists          add a list (409 on a name the user already has, any case, or past the cap)
    PATCH /lists/{id}     edit; Unsorted can't be renamed or re-kinded (409)
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import current_active_user
from app.core.list_limit_reached_error import ListLimitReachedError
from app.core.list_name_taken_error import ListNameTakenError
from app.core.rate_limit import check_list_write_rate_limit, check_read_rate_limit
from app.core.system_list_locked_error import SystemListLockedError
from app.models.user.user import User
from app.schemas.quick_list.list_create_request import ListCreateRequest
from app.schemas.quick_list.list_response import ListResponse
from app.schemas.quick_list.list_update_request import ListUpdateRequest
from app.services.quick_list import quick_list_service

router = APIRouter(prefix="/lists", tags=["lists"], dependencies=[Depends(current_active_user)])


@router.get("", response_model=list[ListResponse], dependencies=[Depends(check_read_rate_limit)])
async def list_lists(user: User = Depends(current_active_user)) -> list[ListResponse]:
    return await quick_list_service.list_lists(user.id)


@router.post(
    "",
    response_model=ListResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(check_list_write_rate_limit)],
)
async def create_list(body: ListCreateRequest, user: User = Depends(current_active_user)) -> ListResponse:
    try:
        return await quick_list_service.create_list(user.id, body)
    except (ListNameTakenError, ListLimitReachedError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.patch("/{list_id}", response_model=ListResponse, dependencies=[Depends(check_list_write_rate_limit)])
async def update_list(
    list_id: uuid.UUID, body: ListUpdateRequest, user: User = Depends(current_active_user),
) -> ListResponse:
    try:
        updated = await quick_list_service.update_list(user.id, list_id, body)
    except (ListNameTakenError, SystemListLockedError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if updated is None:
        raise HTTPException(status_code=404, detail="List not found")
    return updated
