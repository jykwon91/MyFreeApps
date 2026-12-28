"""Entries: capture, list, edit, move, delete, and ask for a re-sort.

Capture commits before the categorizer is started, so a note is saved whatever
happens to the Claude call.
"""
import uuid
from datetime import datetime, timezone

from app.core.category_status import CategoryStatus
from app.core.entry_list_cursor import EntryListCursor
from app.core.list_kind import ListKind
from app.core.list_not_found_error import ListNotFoundError
from app.db.session import unit_of_work
from app.mappers import category_correction_mapper, entry_mapper, quick_list_mapper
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

# The categorizer hasn't settled these; the owner naming a list (even the current one) does.
_AWAITING_SORT = frozenset({CategoryStatus.PENDING.value, CategoryStatus.FAILED.value})


async def capture(user_id: uuid.UUID, request: EntryCreateRequest) -> tuple[EntryResponse, bool]:
    """Save the note in Unsorted and start sorting it; returns the entry and whether it is new.

    The same ``client_id`` again returns the first entry and starts nothing.
    """
    captured_at = request.captured_at or datetime.now(timezone.utc)
    async with unit_of_work() as db:
        unsorted = await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))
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

    Naming a list is the owner's decision, recorded as the correction the categorizer
    learns from and marking the entry CORRECTED (no more retries): a move to another
    list, or the current list while the categorizer hasn't settled it. Moving off a
    watch-and-listen list clears ``consume_tag``, and a tag sent for an entry on any
    other kind of list is ignored (the rest of the request still applies).

    New text on an entry the owner hasn't placed themselves starts a fresh categorizer
    attempt, with the automatic-attempt count back at zero (the route charges every
    text edit to its own budget). A call still in flight for the old text is never
    joined by a second one: its result is dropped (the edit moved ``updated_at`` on)
    and that call starts the fresh attempt as it finishes.

    Raises ``ListNotFoundError`` for a list the user hasn't got.
    """
    sent = request.model_fields_set
    resort = False
    async with unit_of_work() as db:
        entry = await entry_repository.get_for_user(db, user_id, entry_id)
        if entry is None:
            return None
        decided = request.list_id is not None and (
            request.list_id != entry.list_id or entry.category_status in _AWAITING_SORT
        )
        target_id = entry.list_id
        if decided and request.list_id is not None:
            target_id = request.list_id
        target = await quick_list_repository.get_for_user(db, user_id, target_id)
        if target is None:
            raise ListNotFoundError("List not found")
        on_consume_list = target.kind == ListKind.CONSUME
        text_changed = request.text is not None and request.text != entry.text
        if request.text is not None:
            entry.text = request.text
        if request.done is not None:
            entry.done = request.done
        if decided:
            entry.list_id = target.id
            entry.category_status = CategoryStatus.CORRECTED.value
            entry.category_error = None
            entry.suggested_list_id = None
            if not on_consume_list:
                entry.consume_tag = None
        if "consume_tag" in sent and on_consume_list:
            entry.consume_tag = None
            if request.consume_tag is not None:
                entry.consume_tag = request.consume_tag.value
        resort = text_changed and entry.category_status != CategoryStatus.CORRECTED.value
        if resort:
            # A pending entry may have a call in flight: keep its claim time so no second
            # call starts. A sorted or failed one has none, so it may be claimed at once.
            if entry.category_status != CategoryStatus.PENDING.value:
                entry.category_attempted_at = None
            entry.category_status = CategoryStatus.PENDING.value
            entry.category_error = None
            entry.suggested_list_id = None
            entry.confidence = None
            entry.category_attempts = 0
        entry = await entry_repository.save(db, entry)
        if decided:
            await category_correction_repository.upsert_for_entry(db, category_correction_mapper.move_values(entry))
        response = entry_mapper.to_response(entry)
    if resort:
        categorizer_service.spawn_categorization(user_id, entry_id)
    return response


async def delete_entry(user_id: uuid.UUID, entry_id: uuid.UUID) -> bool:
    async with unit_of_work() as db:
        return await entry_repository.delete_for_user(db, user_id, entry_id)


async def request_categorization(user_id: uuid.UUID, entry_id: uuid.UUID) -> EntryResponse | None:
    """Queue a retry of an entry the categorizer left unsorted; None when the user has no such entry.

    A retryable entry is written back to PENDING at once (its failure cleared, no
    attempt counted), so every read shows it waiting; the retry then waits for a call
    slot and only then claims it, like an automatic attempt, so a long queue can't let
    the claim go stale and pay for the same entry twice. An entry already sorted,
    corrected or mid-call is returned as it is.
    """
    async with unit_of_work() as db:
        queued = await entry_repository.queue_manual_retry(db, user_id, entry_id, now=datetime.now(timezone.utc))
        if queued is None:
            entry = await entry_repository.get_for_user(db, user_id, entry_id)
            if entry is None:
                return None
            return entry_mapper.to_response(entry)
        response = entry_mapper.to_response(queued)
    categorizer_service.spawn_manual_retry(user_id, entry_id)
    return response
