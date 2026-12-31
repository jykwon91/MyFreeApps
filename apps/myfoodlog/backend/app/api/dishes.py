"""Dishes eaten on a visit. Every route needs the signed-in user (router-level dependency).

    POST   /dishes                 add a dish by hand (idempotent on client_id; 201 new, 200 replay)
    GET    /dishes?visit_id=       the visit's dishes
    PATCH  /dishes/{id}
    DELETE /dishes/{id}            its photos stay on the visit

Another user's visit or dish is a 404, never a 403.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.api.record_deleted_http_error import record_deleted_http_error
from app.core.auth import current_active_user
from app.core.dish_not_found_error import DishNotFoundError
from app.core.record_deleted_error import RecordDeletedError
from app.core.rate_limit import check_read_rate_limit, check_write_rate_limit
from app.core.visit_not_found_error import VisitNotFoundError
from app.models.user.user import User
from app.schemas.food_log.dish_create_request import DishCreateRequest
from app.schemas.food_log.dish_response import DishResponse
from app.schemas.food_log.dish_update_request import DishUpdateRequest
from app.services.food_log import dish_service

router = APIRouter(prefix="/dishes", tags=["dishes"], dependencies=[Depends(current_active_user)])

_NOT_FOUND = "Dish not found"
_VISIT_NOT_FOUND = "Visit not found"


@router.post(
    "", response_model=DishResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(check_write_rate_limit)],
)
async def create_dish(
    body: DishCreateRequest, response: Response, user: User = Depends(current_active_user),
) -> DishResponse:
    try:
        dish, created = await dish_service.create(user.id, body)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_VISIT_NOT_FOUND) from exc
    except RecordDeletedError as exc:
        raise record_deleted_http_error("dish") from exc
    if not created:
        response.status_code = status.HTTP_200_OK
    return dish


@router.get("", response_model=list[DishResponse], dependencies=[Depends(check_read_rate_limit)])
async def list_dishes(visit_id: uuid.UUID = Query(), user: User = Depends(current_active_user)) -> list[DishResponse]:
    try:
        return await dish_service.list_for_visit(user.id, visit_id)
    except VisitNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_VISIT_NOT_FOUND) from exc


@router.patch("/{dish_id}", response_model=DishResponse, dependencies=[Depends(check_write_rate_limit)])
async def update_dish(
    dish_id: uuid.UUID, body: DishUpdateRequest, user: User = Depends(current_active_user),
) -> DishResponse:
    try:
        return await dish_service.update(user.id, dish_id, body)
    except DishNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc


@router.delete("/{dish_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(check_write_rate_limit)])
async def delete_dish(dish_id: uuid.UUID, user: User = Depends(current_active_user)) -> None:
    try:
        await dish_service.delete(user.id, dish_id)
    except DishNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=_NOT_FOUND) from exc
