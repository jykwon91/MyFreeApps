"""Places: create (idempotent), read, edit, delete and merge. Every call is scoped to one user.

A place merged into another leaves a ``place_merge`` row, so a phone that was offline during the merge can
still send a visit for the old place id, or replay the old place's creation by its ``client_id``, and land on
the surviving place. Reads and creates follow a merge; an edit or a delete of the old id does not (a replayed
delete must not remove the survivor), it is a 404.
"""
import uuid

from platform_shared.core.storage import StorageClient
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deleted_entity import DeletedEntity
from app.core.page_cursor import PageCursor
from app.core.place_not_found_error import PlaceNotFoundError
from app.core.same_place_merge_error import SamePlaceMergeError
from app.db.session import unit_of_work
from app.mappers import place_mapper
from app.models.food_log.place import Place
from app.repositories.food_log import (
    deleted_record_repository,
    media_repository,
    place_merge_repository,
    place_repository,
    visit_repository,
)
from app.schemas.food_log.place_create_request import PlaceCreateRequest
from app.schemas.food_log.place_list_page import PlaceListPage
from app.schemas.food_log.place_response import PlaceResponse
from app.schemas.food_log.place_update_request import PlaceUpdateRequest
from app.services.food_log import deleted_record_service

_EDITABLE = ("name", "address", "cuisine", "list_state", "never_nudge")


async def resolve_place(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID) -> Place:
    """The user's place with this id, or the place it was merged into. Raises ``PlaceNotFoundError``.

    The place is read under a ``FOR KEY SHARE`` lock held to the end of the caller's transaction. A merge that
    is deleting the place holds it ``FOR UPDATE``, so this waits for the merge to commit, then finds the place
    gone and follows the ``place_merge`` row to the survivor; a visit saved right after therefore lands on the
    survivor and is never cascaded away with the merged place.
    """
    place = await place_repository.get_for_user(db, user_id, place_id, lock_key_share=True)
    if place is None:
        merge = await place_merge_repository.find_by_place_id(db, user_id, place_id)
        if merge is not None:
            place = await place_repository.get_for_user(db, user_id, merge.into_place_id, lock_key_share=True)
    if place is None:
        raise PlaceNotFoundError
    return place


async def create(user_id: uuid.UUID, request: PlaceCreateRequest) -> tuple[PlaceResponse, bool]:
    """Save the place; returns it and whether it is new.

    The same ``client_id``, or the same OpenStreetMap element, returns the first place unchanged. The
    ``client_id`` or OpenStreetMap element of a place since merged away returns the place it was merged into.
    Raises ``RecordDeletedError`` for a ``client_id`` of a place the owner deleted.
    """
    async with unit_of_work() as db:
        survivor = await _merged_into(db, user_id, request)
        if survivor is not None:
            return place_mapper.to_response(survivor), False
        place, created = await place_repository.insert_idempotent(db, place_mapper.new_place_values(user_id, request))
        if created:
            await deleted_record_service.refuse_if_deleted(db, user_id, DeletedEntity.PLACE, request.client_id)
            # A merge may have committed between the first look and the insert (which then found no place to
            # conflict with): look again, and give the new row up for the survivor.
            survivor = await _merged_into(db, user_id, request)
            if survivor is not None:
                await place_repository.delete_for_user(db, user_id, place.id)
                return place_mapper.to_response(survivor), False
        return place_mapper.to_response(place), created


async def _merged_into(db: AsyncSession, user_id: uuid.UUID, request: PlaceCreateRequest) -> Place | None:
    """The surviving place when this create's ``client_id`` or OpenStreetMap element belongs to a merged-away place."""
    merge = await place_merge_repository.find_by_client_id(db, user_id, request.client_id)
    if merge is None and request.provider_ref is not None:
        merge = await place_merge_repository.find_by_provider_ref(db, user_id, request.provider.value, request.provider_ref)
    if merge is None:
        return None
    return await place_repository.get_for_user(db, user_id, merge.into_place_id)


async def get(user_id: uuid.UUID, place_id: uuid.UUID) -> PlaceResponse:
    async with unit_of_work() as db:
        return place_mapper.to_response(await resolve_place(db, user_id, place_id))


async def list_places(user_id: uuid.UUID, *, list_state: str | None, cursor: str | None, limit: int) -> PlaceListPage:
    """One page, newest first. Raises ``InvalidCursorError`` on a cursor we didn't issue."""
    after = PageCursor.decode(cursor) if cursor else None
    async with unit_of_work() as db:
        rows = await place_repository.list_page(db, user_id, list_state=list_state, cursor=after, limit=limit + 1)
    page = rows[:limit]
    has_more = len(rows) > limit
    next_cursor = PageCursor(moment=page[-1].created_at, id=page[-1].id).encode() if has_more else None
    return PlaceListPage(items=[place_mapper.to_response(row) for row in page], has_more=has_more, next_cursor=next_cursor)


async def _own_place(db: AsyncSession, user_id: uuid.UUID, place_id: uuid.UUID) -> Place:
    """The user's place with exactly this id: a merged-away id is gone, so a stale edit or delete can't reach the survivor."""
    place = await place_repository.get_for_user(db, user_id, place_id)
    if place is None:
        raise PlaceNotFoundError
    return place


async def update(user_id: uuid.UUID, place_id: uuid.UUID, request: PlaceUpdateRequest) -> PlaceResponse:
    async with unit_of_work() as db:
        place = await _own_place(db, user_id, place_id)
        sent = request.model_fields_set
        for field in _EDITABLE:
            if field not in sent:
                continue
            value = getattr(request, field)
            if field in {"name", "never_nudge"} and value is None:
                continue
            setattr(place, field, value.value if hasattr(value, "value") else value)
        return place_mapper.to_response(await place_repository.save(db, place))


async def delete(user_id: uuid.UUID, place_id: uuid.UUID, storage: StorageClient) -> None:
    """Delete the place with its visits, dishes and photos, then the photos' files."""
    async with unit_of_work() as db:
        place = await _own_place(db, user_id, place_id)
        keys = await media_repository.keys_for_place(db, user_id, place.id)
        merged_client_ids = await place_merge_repository.from_client_ids_into(db, user_id, place.id)
        await deleted_record_repository.add(db, user_id, DeletedEntity.PLACE, [place.client_id, *merged_client_ids])
        await place_repository.delete_for_user(db, user_id, place.id)
    await delete_stored_files(storage, keys)


async def merge(user_id: uuid.UUID, from_place_id: uuid.UUID, into_place_id: uuid.UUID) -> PlaceResponse:
    """Move every visit of ``from_place_id`` to ``into_place_id`` and remove the first, remembering the merge.

    The survivor keeps its own list state unless it has none, and stays un-nudgeable if either place was.
    """
    if from_place_id == into_place_id:
        raise SamePlaceMergeError
    async with unit_of_work() as db:
        # Both places locked FOR UPDATE, in id order, before anything moves: a visit being saved on either one
        # finishes first (its key-share lock blocks this), and one that starts later waits and is redirected.
        locked = await place_repository.lock_for_update(db, user_id, [from_place_id, into_place_id])
        source, target = locked.get(from_place_id), locked.get(into_place_id)
        if source is None or target is None:
            raise PlaceNotFoundError
        if target.list_state is None:
            target.list_state = source.list_state
        target.never_nudge = target.never_nudge or source.never_nudge
        await place_repository.save(db, target)
        await visit_repository.move_to_place(db, user_id, from_place=source.id, to_place=target.id)
        await place_merge_repository.repoint(db, user_id, from_place=source.id, to_place=target.id)
        await place_merge_repository.add(db, user_id, source=source, into_place_id=target.id)
        await place_repository.delete_for_user(db, user_id, source.id)
        return place_mapper.to_response(target)
