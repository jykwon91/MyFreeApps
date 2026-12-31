"""Dishes: create (idempotent), list, edit and delete. Every call is scoped to one user."""
import uuid

from app.core.deleted_entity import DeletedEntity
from app.core.dish_not_found_error import DishNotFoundError
from app.core.visit_not_found_error import VisitNotFoundError
from app.db.session import unit_of_work
from app.mappers import dish_mapper
from app.repositories.food_log import deleted_record_repository, dish_repository, visit_repository
from app.schemas.food_log.dish_create_request import DishCreateRequest
from app.schemas.food_log.dish_response import DishResponse
from app.schemas.food_log.dish_update_request import DishUpdateRequest
from app.services.food_log import deleted_record_service

_EDITABLE = ("name", "reaction", "order_again")


async def create(user_id: uuid.UUID, request: DishCreateRequest) -> tuple[DishResponse, bool]:
    """Save the dish on one of the user's visits; the same ``client_id`` returns the first dish unchanged.

    Raises ``RecordDeletedError`` for a ``client_id`` of a dish the owner deleted.
    """
    async with unit_of_work() as db:
        if await visit_repository.get_for_user(db, user_id, request.visit_id) is None:
            raise VisitNotFoundError
        dish, created = await dish_repository.insert_idempotent(db, dish_mapper.new_dish_values(user_id, request))
        if created:
            await deleted_record_service.refuse_if_deleted(db, user_id, DeletedEntity.DISH, request.client_id)
        return dish_mapper.to_response(dish), created


async def list_for_visit(user_id: uuid.UUID, visit_id: uuid.UUID) -> list[DishResponse]:
    async with unit_of_work() as db:
        if await visit_repository.get_for_user(db, user_id, visit_id) is None:
            raise VisitNotFoundError
        return [dish_mapper.to_response(row) for row in await dish_repository.list_for_visit(db, user_id, visit_id)]


async def update(user_id: uuid.UUID, dish_id: uuid.UUID, request: DishUpdateRequest) -> DishResponse:
    async with unit_of_work() as db:
        dish = await dish_repository.get_for_user(db, user_id, dish_id)
        if dish is None:
            raise DishNotFoundError
        sent = request.model_fields_set
        for field in _EDITABLE:
            if field not in sent:
                continue
            value = getattr(request, field)
            if field == "name" and value is None:
                continue
            setattr(dish, field, value.value if hasattr(value, "value") else value)
        return dish_mapper.to_response(await dish_repository.save(db, dish))


async def delete(user_id: uuid.UUID, dish_id: uuid.UUID) -> None:
    """Delete the dish; its photos stay on the visit."""
    async with unit_of_work() as db:
        dish = await dish_repository.get_for_user(db, user_id, dish_id)
        if dish is None:
            raise DishNotFoundError
        await deleted_record_repository.add(db, user_id, DeletedEntity.DISH, [dish.client_id])
        await dish_repository.delete_for_user(db, user_id, dish_id)
