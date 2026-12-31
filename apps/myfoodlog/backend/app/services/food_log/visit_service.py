"""Visits: create (idempotent), read, edit and delete. Every call is scoped to one user.

A visit stores the confirmed place and the times, never the device's position. When a visit says whether the
owner would return, the place's go-back / skip list state follows it.
"""
import uuid
from collections import defaultdict
from datetime import datetime, timezone

from platform_shared.core.storage import StorageClient
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deleted_entity import DeletedEntity
from app.core.invalid_visit_times_error import InvalidVisitTimesError
from app.core.page_cursor import PageCursor
from app.core.place_list_state import PlaceListState
from app.core.visit_not_found_error import VisitNotFoundError
from app.db.session import unit_of_work
from app.mappers import dish_mapper, media_mapper, visit_mapper
from app.models.food_log.visit import Visit
from app.repositories.food_log import (
    deleted_record_repository, dish_repository, media_repository, place_repository, visit_repository,
)
from app.schemas.food_log.dish_response import DishResponse
from app.schemas.food_log.media_response import MediaResponse
from app.schemas.food_log.visit_create_request import VisitCreateRequest
from app.schemas.food_log.visit_list_page import VisitListPage
from app.schemas.food_log.visit_response import VisitResponse
from app.schemas.food_log.visit_update_request import VisitUpdateRequest
from app.services.food_log import deleted_record_service, place_service

_PLAIN_FIELDS = ("visited_at", "local_tz", "left_at", "reaction", "would_return", "notes")


async def _follow_would_return(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID, would_return: bool | None) -> None:
    if would_return is None:
        return
    state = PlaceListState.GO_BACK if would_return else PlaceListState.SKIP
    await place_repository.set_list_state(db, user_id, place_id, state.value)


async def create(user_id: uuid.UUID, request: VisitCreateRequest) -> tuple[VisitResponse, bool]:
    """Save the visit; returns it and whether it is new. The same ``client_id`` returns the first visit unchanged.

    A ``place_id`` of a place merged away since resolves to the surviving place. Raises ``RecordDeletedError``
    for a ``client_id`` of a visit the owner deleted.
    """
    async with unit_of_work() as db:
        place = await place_service.resolve_place(db, user_id, request.place_id)
        visit, created = await visit_repository.insert_idempotent(
            db, visit_mapper.new_visit_values(user_id, place.id, request),
        )
        if created:
            await deleted_record_service.refuse_if_deleted(db, user_id, DeletedEntity.VISIT, request.client_id)
            await _follow_would_return(db, user_id, place.id, visit.would_return)
        return visit_mapper.to_response(visit), created


async def _get(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> Visit:
    visit = await visit_repository.get_for_user(db, user_id, visit_id)
    if visit is None:
        raise VisitNotFoundError
    return visit


async def get(user_id: uuid.UUID, visit_id: uuid.UUID) -> VisitResponse:
    async with unit_of_work() as db:
        return visit_mapper.to_response(await _get(db, user_id, visit_id))


async def list_visits(
    user_id: uuid.UUID, *, place_id: uuid.UUID | None, cursor: str | None, limit: int, storage: StorageClient,
) -> VisitListPage:
    """One page, newest visit first, each with its place's name, dishes and photos (three queries for the page,
    not three per visit). Raises ``InvalidCursorError`` on a cursor we didn't issue."""
    after = PageCursor.decode(cursor) if cursor else None
    async with unit_of_work() as db:
        rows = await visit_repository.list_page(db, user_id, place_id=place_id, cursor=after, limit=limit + 1)
        page = rows[:limit]
        visit_ids = [row.id for row in page]
        names = await place_repository.names_for_user(db, user_id, [row.place_id for row in page])
        dishes_by_visit: dict[uuid.UUID, list[DishResponse]] = defaultdict(list)
        for dish in await dish_repository.list_for_visits(db, user_id, visit_ids):
            dishes_by_visit[dish.visit_id].append(dish_mapper.to_response(dish))
        media_by_visit: dict[uuid.UUID, list[MediaResponse]] = defaultdict(list)
        for media in await media_repository.list_for_visits(db, user_id, visit_ids):
            media_by_visit[media.visit_id].append(media_mapper.to_response(media, storage))
    has_more = len(rows) > limit
    next_cursor = PageCursor(moment=page[-1].visited_at, id=page[-1].id).encode() if has_more else None
    return VisitListPage(items=[
            visit_mapper.to_card(
                row, place_name=names[row.place_id], dishes=dishes_by_visit[row.id], media=media_by_visit[row.id],
            )
            for row in page
        ], has_more=has_more, next_cursor=next_cursor)


async def update(user_id: uuid.UUID, visit_id: uuid.UUID, request: VisitUpdateRequest) -> VisitResponse:
    async with unit_of_work() as db:
        visit = await _get(db, user_id, visit_id)
        sent = request.model_fields_set
        for field in _PLAIN_FIELDS:
            if field not in sent:
                continue
            value = getattr(request, field)
            if value is None and field in {"visited_at", "local_tz"}:
                continue
            setattr(visit, field, value.value if hasattr(value, "value") else value)
        if "nudge_dismissed" in sent and request.nudge_dismissed is not None:
            visit.nudge_dismissed_at = datetime.now(timezone.utc) if request.nudge_dismissed else None
        if visit.left_at is not None and visit.left_at < visit.visited_at:
            raise InvalidVisitTimesError
        if "would_return" in sent:
            await _follow_would_return(db, user_id, visit.place_id, visit.would_return)
        return visit_mapper.to_response(await visit_repository.save(db, visit))


async def delete(user_id: uuid.UUID, visit_id: uuid.UUID, storage: StorageClient) -> None:
    """Delete the visit with its dishes and photos, then the photos' files."""
    async with unit_of_work() as db:
        visit = await _get(db, user_id, visit_id)
        keys = await media_repository.keys_for_visit(db, user_id, visit.id)
        await deleted_record_repository.add(db, user_id, DeletedEntity.VISIT, [visit.client_id])
        await visit_repository.delete_for_user(db, user_id, visit.id)
    await delete_stored_files(storage, keys)
