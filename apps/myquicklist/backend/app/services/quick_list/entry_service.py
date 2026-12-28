"""Entries: capture, list, edit, move, delete, and ask for a re-sort.

Capture commits before the categorizer is started, so a note is saved whatever
happens to the Claude call.
"""
import uuid
from datetime import datetime, timezone

from app.core.category_status import CategoryStatus
from app.core.entry_list_cursor import EntryListCursor
from app.core.list_not_found_error import ListNotFoundError
from app.db.session import unit_of_work
from app.mappers import category_correction_mapper, entry_mapper
from app.repositories.quick_list import (
    category_correction_repository,
    entry_repository,
    quick_list_repository,
)
from app.schemas.quick_list.entry_create_request import EntryCreateRequest
from app.schemas.quick_list.entry_list_page import EntryListPage
from app.schemas.quick_list.entry_response import EntryResponse
from app.schemas.quick_list.entry_update_request import EntryUpdateRequest
from app.services.categorizer import categorizer_service
from app.services.quick_list.quick_list_service import ensure_starter_lists


async def capture(user_id: uuid.UUID, request: EntryCreateRequest) -> tuple[EntryResponse, bool]:
    """Save the note in Unsorted and start sorting it; returns the entry and whether it is new.

    The same ``client_id`` again returns the first entry and starts nothing.
    """
    captured_at = request.captured_at or datetime.now(timezone.utc)
    async with unit_of_work() as db:
        unsorted = await ensure_starter_lists(db, user_id)
        entry, created = await entry_repository.insert_idempotent(
            db, entry_mapper.new_entry_values(user_id, unsorted.id, request, captured_at),
        )
        response = entry_mapper.to_response(entry)
    if created:
        categorizer_service.spawn_categorization(user_id, response.id)
    return response, created


async def list_entries(
    user_id: uuid.UUID,
    *,
    list_id: uuid.UUID | None,
    done: bool | None,
    search: str | None,
    cursor: str | None,
    limit: int,
) -> EntryListPage:
    """One page, newest capture first. Raises ``InvalidEntryCursorError`` on a cursor we didn't issue.

    Also starts a background retry of entries the categorizer couldn't sort yet.
    """
    after = EntryListCursor.decode(cursor) if cursor else None
    async with unit_of_work() as db:
        rows = await entry_repository.list_page(
            db, user_id, list_id=list_id, done=done, search=search, cursor=after, limit=limit + 1,
        )
        items = [entry_mapper.to_response(row) for row in rows[:limit]]
    categorizer_service.spawn_sweep(user_id)
    has_more = len(rows) > limit
    next_cursor = None
    if has_more:
        last = items[-1]
        next_cursor = EntryListCursor(captured_at=last.captured_at, id=last.id).encode()
    return EntryListPage(items=items, has_more=has_more, next_cursor=next_cursor)


async def update_entry(
    user_id: uuid.UUID, entry_id: uuid.UUID, request: EntryUpdateRequest,
) -> EntryResponse | None:
    """The edited entry, or None when the user has no such entry.

    A move to another list marks it CORRECTED and records the correction the
    categorizer learns from. Raises ``ListNotFoundError`` for a list the user hasn't got.
    """
    sent = request.model_fields_set
    async with unit_of_work() as db:
        entry = await entry_repository.get_for_user(db, user_id, entry_id)
        if entry is None:
            return None
        if request.text is not None:
            entry.text = request.text
        if request.done is not None:
            entry.done = request.done
        if "consume_tag" in sent:
            entry.consume_tag = None
            if request.consume_tag is not None:
                entry.consume_tag = request.consume_tag.value
        moved = request.list_id is not None and request.list_id != entry.list_id
        if moved:
            target = await quick_list_repository.get_for_user(db, user_id, request.list_id)
            if target is None:
                raise ListNotFoundError("List not found")
            entry.list_id = target.id
            entry.category_status = CategoryStatus.CORRECTED.value
            entry.category_error = None
        entry = await entry_repository.save(db, entry)
        if moved:
            await category_correction_repository.replace_for_entry(
                db, category_correction_mapper.from_move(entry),
            )
        return entry_mapper.to_response(entry)


async def delete_entry(user_id: uuid.UUID, entry_id: uuid.UUID) -> bool:
    async with unit_of_work() as db:
        return await entry_repository.delete_for_user(db, user_id, entry_id)


async def request_categorization(user_id: uuid.UUID, entry_id: uuid.UUID) -> EntryResponse | None:
    """Retry sorting an entry the categorizer left in Unsorted; None when the user has no such entry.

    An entry already sorted, corrected, or mid-call is returned as it is.
    """
    claimed_at = await categorizer_service.claim_manual_retry(user_id, entry_id)
    async with unit_of_work() as db:
        entry = await entry_repository.get_for_user(db, user_id, entry_id)
        if entry is None:
            return None
        response = entry_mapper.to_response(entry)
    if claimed_at is not None:
        categorizer_service.spawn_claimed(user_id, entry_id, claimed_at)
    return response
