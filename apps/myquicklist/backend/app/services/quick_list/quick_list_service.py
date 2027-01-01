"""Lists: the starter set on first use, reading, creating and editing them."""
import uuid

from app.core.list_limit_reached_error import ListLimitReachedError
from app.core.quick_list_constants import MAX_LISTS_PER_USER
from app.core.system_list_locked_error import SystemListLockedError
from app.db.session import unit_of_work
from app.mappers import quick_list_mapper
from app.repositories.quick_list import quick_list_repository
from app.schemas.quick_list.list_create_request import ListCreateRequest
from app.schemas.quick_list.list_response import ListResponse
from app.schemas.quick_list.list_update_request import ListUpdateRequest


async def list_lists(user_id: uuid.UUID) -> list[ListResponse]:
    """The user's lists with their open (not done) counts, seeding Unsorted and the starter lists on first use."""
    async with unit_of_work() as db:
        await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))
        rows = await quick_list_repository.list_with_open_counts(db, user_id)
        return [quick_list_mapper.to_response(row, count) for row, count in rows]


async def create_list(user_id: uuid.UUID, request: ListCreateRequest) -> ListResponse:
    """Raises ``ListLimitReachedError`` at ``MAX_LISTS_PER_USER`` and ``ListNameTakenError`` on a duplicate name."""
    async with unit_of_work() as db:
        await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))
        if await quick_list_repository.count_for_user(db, user_id) >= MAX_LISTS_PER_USER:
            raise ListLimitReachedError(f"You can have at most {MAX_LISTS_PER_USER} lists")
        sort_order = request.sort_order
        if sort_order is None:
            sort_order = await quick_list_repository.next_sort_order(db, user_id)
        row = await quick_list_repository.save(db, quick_list_mapper.new_list(user_id, request, sort_order))
        return quick_list_mapper.to_response(row, 0)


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
        count = await quick_list_repository.open_count(db, user_id, row.id)
        return quick_list_mapper.to_response(row, count)
