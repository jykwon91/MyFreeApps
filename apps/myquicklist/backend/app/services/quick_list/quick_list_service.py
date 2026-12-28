"""Lists: the starter set on first use, reading, creating and editing them."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.starter_lists import STARTER_LISTS
from app.core.system_list_locked_error import SystemListLockedError
from app.db.session import unit_of_work
from app.mappers import quick_list_mapper
from app.models.quick_list.quick_list import QuickList
from app.repositories.quick_list import quick_list_repository
from app.schemas.quick_list.list_create_request import ListCreateRequest
from app.schemas.quick_list.list_response import ListResponse
from app.schemas.quick_list.list_update_request import ListUpdateRequest


async def ensure_starter_lists(db: AsyncSession, user_id: uuid.UUID) -> QuickList:
    """The user's Unsorted list, seeding the starter lists first if they have none yet.

    Idempotent: Unsorted can't be deleted, so once it exists the seed never runs again,
    and a concurrent first request loses the insert race harmlessly.
    """
    unsorted = await quick_list_repository.get_system_list(db, user_id)
    if unsorted is not None:
        return unsorted
    await quick_list_repository.insert_ignoring_existing(
        db, [quick_list_mapper.starter_values(user_id, starter) for starter in STARTER_LISTS],
    )
    seeded = await quick_list_repository.get_system_list(db, user_id)
    if seeded is None:
        raise RuntimeError("Seeding the starter lists left the user without an Unsorted list")
    return seeded


async def list_lists(user_id: uuid.UUID) -> list[ListResponse]:
    async with unit_of_work() as db:
        await ensure_starter_lists(db, user_id)
        rows = await quick_list_repository.list_for_user(db, user_id)
        return [quick_list_mapper.to_response(row) for row in rows]


async def create_list(user_id: uuid.UUID, request: ListCreateRequest) -> ListResponse:
    async with unit_of_work() as db:
        await ensure_starter_lists(db, user_id)
        sort_order = request.sort_order
        if sort_order is None:
            sort_order = await quick_list_repository.next_sort_order(db, user_id)
        row = await quick_list_repository.save(db, quick_list_mapper.new_list(user_id, request, sort_order))
        return quick_list_mapper.to_response(row)


async def update_list(
    user_id: uuid.UUID, list_id: uuid.UUID, request: ListUpdateRequest,
) -> ListResponse | None:
    """The edited list, or None when the user has no such list.

    Raises ``SystemListLockedError`` on renaming or re-kinding Unsorted and
    ``ListNameTakenError`` on a duplicate name.
    """
    async with unit_of_work() as db:
        row = await quick_list_repository.get_for_user(db, user_id, list_id)
        if row is None:
            return None
        changes_identity = request.name is not None or request.kind is not None
        if row.is_system and changes_identity:
            raise SystemListLockedError("The Unsorted list can't be renamed or changed to another kind")
        if request.name is not None:
            row.name = request.name
        if request.kind is not None:
            row.kind = request.kind.value
        if request.description is not None:
            row.description = request.description
        if request.sort_order is not None:
            row.sort_order = request.sort_order
        row = await quick_list_repository.save(db, row)
        return quick_list_mapper.to_response(row)
