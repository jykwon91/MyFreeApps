"""Repository rules on real Postgres: idempotent capture, the categorizer claim, seeding, corrections."""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from quick_list_support import SignedIn
from sqlalchemy import event, func, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.categorizer_constants import ATTEMPT_STALE_SECONDS, MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus
from app.core.starter_lists import STARTER_LISTS
from app.db.session import unit_of_work
from app.core.entry_list_cursor import EntryListCursor
from app.mappers import category_correction_mapper, entry_mapper, quick_list_mapper
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.repositories.quick_list import category_correction_repository, entry_repository, quick_list_repository
from app.schemas.quick_list.entry_create_request import EntryCreateRequest

_NOW = datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc)


async def ensure_starter_lists(db: AsyncSession, user_id: uuid.UUID) -> QuickList:
    return await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))


async def _insert(
    user_id: uuid.UUID, client_id: uuid.UUID, note: str = "note", captured_at: datetime = _NOW,
) -> tuple[Entry, bool]:
    async with unit_of_work() as db:
        unsorted = await ensure_starter_lists(db, user_id)
        request = EntryCreateRequest(text=note, client_id=client_id)
        return await entry_repository.insert_idempotent(
            db, entry_mapper.new_entry_values(user_id, unsorted.id, request, captured_at),
        )


async def _count_entries(user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        return int((await db.execute(select(func.count()).select_from(Entry).where(Entry.user_id == user_id))).scalar_one())


async def test_the_same_client_id_twice_is_one_entry(owner: SignedIn) -> None:
    client_id = uuid.uuid4()
    first, first_created = await _insert(owner.user.id, client_id, "first text")
    again, again_created = await _insert(owner.user.id, client_id, "replayed with other text")
    assert first_created is True
    assert again_created is False
    assert again.id == first.id
    assert again.text == "first text"
    assert await _count_entries(owner.user.id) == 1


async def test_two_users_may_send_the_same_client_id(owner: SignedIn, stranger: SignedIn) -> None:
    client_id = uuid.uuid4()
    mine, _ = await _insert(owner.user.id, client_id)
    theirs, created = await _insert(stranger.user.id, client_id)
    assert created is True
    assert theirs.id != mine.id


async def test_one_user_with_two_client_ids_gets_two_entries(owner: SignedIn) -> None:
    await _insert(owner.user.id, uuid.uuid4(), "same text")
    await _insert(owner.user.id, uuid.uuid4(), "same text")
    assert await _count_entries(owner.user.id) == 2


async def test_seeding_twice_leaves_one_set_of_starter_lists(owner: SignedIn) -> None:
    async with unit_of_work() as db:
        first = await ensure_starter_lists(db, owner.user.id)
    async with unit_of_work() as db:
        second = await ensure_starter_lists(db, owner.user.id)
        count = (await db.execute(select(func.count()).select_from(QuickList).where(QuickList.user_id == owner.user.id))).scalar_one()
    assert first.id == second.id
    assert count == len(STARTER_LISTS)


async def _claim(user_id: uuid.UUID, entry_id: uuid.UUID, now: datetime, *, manual: bool = False) -> Entry | None:
    async with unit_of_work() as db:
        return await entry_repository.claim_for_categorizing(db, user_id, entry_id, now=now, manual=manual)


async def test_an_entry_in_flight_cannot_be_claimed_again_until_its_attempt_goes_stale(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    assert await _claim(owner.user.id, entry.id, _NOW) is not None
    assert await _claim(owner.user.id, entry.id, _NOW + timedelta(seconds=1)) is None
    assert await _claim(owner.user.id, entry.id, _NOW + timedelta(seconds=1), manual=True) is None
    stale = _NOW + timedelta(seconds=ATTEMPT_STALE_SECONDS + 1)
    reclaimed = await _claim(owner.user.id, entry.id, stale)
    assert reclaimed is not None
    assert reclaimed.category_attempts == 2


async def test_another_user_cannot_claim_an_entry(owner: SignedIn, stranger: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    assert await _claim(stranger.user.id, entry.id, _NOW, manual=True) is None


_SORTED = {"category_status": CategoryStatus.SORTED.value, "confidence": 0.9, "category_error": None}


async def _apply(user_id: uuid.UUID, entry_id: uuid.UUID, version: datetime) -> bool:
    async with unit_of_work() as db:
        return await entry_repository.apply_categorizer_result(
            db, user_id, entry_id, claimed_version=version, values=_SORTED,
        )


async def test_a_result_lands_only_while_its_claim_holds(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    claimed = await _claim(owner.user.id, entry.id, _NOW)
    assert claimed is not None
    assert await _apply(owner.user.id, entry.id, claimed.updated_at - timedelta(seconds=5)) is False
    assert await _apply(owner.user.id, entry.id, claimed.updated_at) is True


async def test_a_result_never_overwrites_an_edit_made_mid_call(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4(), "original")
    claimed = await _claim(owner.user.id, entry.id, _NOW)
    assert claimed is not None
    async with unit_of_work() as db:
        row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
        assert row is not None
        row.text = "edited while the call ran"
        await entry_repository.save(db, row)
    assert await _apply(owner.user.id, entry.id, claimed.updated_at) is False


async def test_a_result_for_a_deleted_entry_lands_nowhere(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    claimed = await _claim(owner.user.id, entry.id, _NOW)
    assert claimed is not None
    async with unit_of_work() as db:
        assert await entry_repository.delete_for_user(db, owner.user.id, entry.id) is True
    assert await _apply(owner.user.id, entry.id, claimed.updated_at) is False
    assert await _count_entries(owner.user.id) == 0


async def test_automatic_retries_stop_at_the_cap_and_skip_low_confidence(owner: SignedIn) -> None:
    capped, _ = await _insert(owner.user.id, uuid.uuid4())
    unsure, _ = await _insert(owner.user.id, uuid.uuid4())
    retryable, _ = await _insert(owner.user.id, uuid.uuid4())
    stale_pending_past_cap, _ = await _insert(owner.user.id, uuid.uuid4())
    queued_pending_past_cap, _ = await _insert(owner.user.id, uuid.uuid4())
    in_flight_pending, _ = await _insert(owner.user.id, uuid.uuid4())
    long_ago = _NOW - timedelta(hours=1)
    async with unit_of_work() as db:
        for entry, status, attempts, error, attempted_at in (
            (capped, CategoryStatus.FAILED, MAX_AUTO_ATTEMPTS, "api_error", long_ago),
            (unsure, CategoryStatus.FAILED, 1, CategorizerErrorCode.LOW_CONFIDENCE.value, long_ago),
            (retryable, CategoryStatus.FAILED, 1, "api_error", long_ago),
            # A claimed entry past the cap whose call died is not swept again (no paid loop);
            # a queued manual retry never claimed is, whatever its attempts (it spent nothing).
            (stale_pending_past_cap, CategoryStatus.PENDING, MAX_AUTO_ATTEMPTS, None, long_ago),
            (queued_pending_past_cap, CategoryStatus.PENDING, MAX_AUTO_ATTEMPTS, None, None),
            (in_flight_pending, CategoryStatus.PENDING, MAX_AUTO_ATTEMPTS, None, _NOW),
        ):
            row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
            assert row is not None
            row.category_status = status.value
            row.category_attempts = attempts
            row.category_error = error
            row.category_attempted_at = attempted_at
            await entry_repository.save(db, row)
        ids = await entry_repository.auto_retryable_ids(db, owner.user.id, now=_NOW, limit=10)
    assert set(ids) == {retryable.id, queued_pending_past_cap.id}
    # The owner can still ask for the capped and unsure ones: queued, then claimed.
    for asked in (capped, unsure):
        async with unit_of_work() as db:
            assert await entry_repository.queue_manual_retry(db, owner.user.id, asked.id, now=_NOW) is not None
        assert await _claim(owner.user.id, asked.id, _NOW, manual=True) is not None


async def test_of_two_concurrent_manual_claims_only_one_wins(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    async with unit_of_work() as db:
        assert await entry_repository.queue_manual_retry(db, owner.user.id, entry.id, now=_NOW) is not None
    # Two retry tasks (two taps, maybe on two workers) claim at once: the database lets one.
    claims = await asyncio.gather(
        _claim(owner.user.id, entry.id, _NOW, manual=True),
        _claim(owner.user.id, entry.id, _NOW, manual=True),
    )
    assert sum(claim is not None for claim in claims) == 1


async def test_a_manual_claim_needs_a_queued_retry(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    async with unit_of_work() as db:
        row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
        assert row is not None
        row.category_status = CategoryStatus.FAILED.value
        await entry_repository.save(db, row)
    # A retry task that arrives after a result landed (FAILED, not re-queued) claims nothing.
    assert await _claim(owner.user.id, entry.id, _NOW, manual=True) is None


async def _other_lists(user_id: uuid.UUID) -> list[QuickList]:
    async with unit_of_work() as db:
        lists = (await db.execute(select(QuickList).where(QuickList.user_id == user_id))).scalars().all()
    return [row for row in lists if not row.is_system]


async def _record_move(user_id: uuid.UUID, entry_id: uuid.UUID, target: QuickList) -> None:
    async with unit_of_work() as db:
        row = await entry_repository.get_for_user(db, user_id, entry_id)
        assert row is not None
        row.list_id = target.id
        row = await entry_repository.save(db, row)
        await category_correction_repository.upsert_for_entry(db, category_correction_mapper.move_values(row))


async def _corrections_for(entry_id: uuid.UUID) -> list[CategoryCorrection]:
    async with unit_of_work() as db:
        return list(
            (await db.execute(select(CategoryCorrection).where(CategoryCorrection.entry_id == entry_id))).scalars()
        )


async def test_an_entry_keeps_one_correction_its_latest_move(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4(), "camp stove fuel")
    first, second = (await _other_lists(owner.user.id))[:2]
    await _record_move(owner.user.id, entry.id, first)
    await _record_move(owner.user.id, entry.id, second)
    corrections = await _corrections_for(entry.id)
    assert [c.list_id for c in corrections] == [second.id]


async def test_two_moves_at_once_leave_one_correction_without_an_error(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4(), "lantern")
    first, second = (await _other_lists(owner.user.id))[:2]
    for _ in range(3):
        await asyncio.gather(
            _record_move(owner.user.id, entry.id, first),
            _record_move(owner.user.id, entry.id, second),
        )
    corrections = await _corrections_for(entry.id)
    assert len(corrections) == 1
    assert corrections[0].list_id in {first.id, second.id}


async def test_deleting_an_entry_deletes_its_correction(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4(), "private")
    await _record_move(owner.user.id, entry.id, (await _other_lists(owner.user.id))[0])
    async with unit_of_work() as db:
        await entry_repository.delete_for_user(db, owner.user.id, entry.id)
    assert await _corrections_for(entry.id) == []


async def test_the_database_refuses_an_entry_on_another_users_list(owner: SignedIn, stranger: SignedIn) -> None:
    async with unit_of_work() as db:
        their_unsorted = await ensure_starter_lists(db, stranger.user.id)
    with pytest.raises(IntegrityError):
        async with unit_of_work() as db:
            await db.execute(
                insert(Entry).values(
                    user_id=owner.user.id,
                    list_id=their_unsorted.id,
                    text="sneaky",
                    client_id=uuid.uuid4(),
                    captured_at=_NOW,
                )
            )
    assert await _count_entries(owner.user.id) == 0


async def test_the_database_refuses_a_correction_on_another_users_list(owner: SignedIn, stranger: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    async with unit_of_work() as db:
        their_unsorted = await ensure_starter_lists(db, stranger.user.id)
    with pytest.raises(IntegrityError):
        async with unit_of_work() as db:
            await category_correction_repository.upsert_for_entry(
                db,
                {
                    "id": uuid.uuid4(),
                    "user_id": owner.user.id,
                    "entry_id": entry.id,
                    "list_id": their_unsorted.id,
                },
            )


@pytest.mark.parametrize("text", ["", "x" * 10_001], ids=["empty", "too-long"])
async def test_the_database_refuses_empty_or_overlong_text(owner: SignedIn, text: str) -> None:
    async with unit_of_work() as db:
        unsorted = await ensure_starter_lists(db, owner.user.id)
    with pytest.raises(IntegrityError):
        async with unit_of_work() as db:
            await db.execute(
                insert(Entry).values(
                    user_id=owner.user.id, list_id=unsorted.id, text=text, client_id=uuid.uuid4(), captured_at=_NOW,
                )
            )


async def test_pages_with_tied_capture_times_order_by_id_and_split_cleanly(owner: SignedIn) -> None:
    for _ in range(5):
        await _insert(owner.user.id, uuid.uuid4(), captured_at=_NOW)
    await _insert(owner.user.id, uuid.uuid4(), captured_at=_NOW - timedelta(minutes=1))
    async with unit_of_work() as db:
        everything = await entry_repository.list_page(
            db, owner.user.id, list_id=None, done=None, search=None, cursor=None, limit=50,
        )
        expected = sorted(everything, key=lambda row: (row.captured_at, row.id), reverse=True)
        assert [row.id for row in everything] == [row.id for row in expected]

        paged: list[uuid.UUID] = []
        cursor = None
        while True:
            page = await entry_repository.list_page(
                db, owner.user.id, list_id=None, done=None, search=None, cursor=cursor, limit=2,
            )
            paged.extend(row.id for row in page)
            if len(page) < 2:
                break
            cursor = EntryListCursor(captured_at=page[-1].captured_at, id=page[-1].id)
    assert paged == [row.id for row in expected]


async def test_open_counts_come_back_with_the_lists_in_one_query(owner: SignedIn) -> None:
    await _insert(owner.user.id, uuid.uuid4(), "open note")
    statements: list[str] = []

    def record(_conn: object, _cursor: object, statement: str, *_args: object) -> None:
        statements.append(statement)

    async with unit_of_work() as db:
        engine = db.get_bind()
        event.listen(engine, "before_cursor_execute", record)
        try:
            rows = await quick_list_repository.list_with_open_counts(db, owner.user.id)
        finally:
            event.remove(engine, "before_cursor_execute", record)
    assert len(statements) == 1
    assert [row.name for row, _count in rows] == [starter.name for starter in STARTER_LISTS]
    assert sum(count for _row, count in rows) == 1
