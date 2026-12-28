"""Repository rules on real Postgres: idempotent capture, the categorizer claim, seeding, corrections."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from quick_list_support import SignedIn
from sqlalchemy import func, select

from app.core.categorizer_constants import ATTEMPT_STALE_SECONDS, MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus
from app.core.starter_lists import STARTER_LISTS
from app.db.session import unit_of_work
from app.mappers import category_correction_mapper, entry_mapper
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.repositories.quick_list import category_correction_repository, entry_repository
from app.schemas.quick_list.entry_create_request import EntryCreateRequest
from app.services.quick_list.quick_list_service import ensure_starter_lists

_NOW = datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc)


async def _insert(user_id: uuid.UUID, client_id: uuid.UUID, note: str = "note") -> tuple[Entry, bool]:
    async with unit_of_work() as db:
        unsorted = await ensure_starter_lists(db, user_id)
        request = EntryCreateRequest(text=note, client_id=client_id)
        return await entry_repository.insert_idempotent(
            db, entry_mapper.new_entry_values(user_id, unsorted.id, request, _NOW),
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


async def test_a_result_lands_only_while_its_claim_holds(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    await _claim(owner.user.id, entry.id, _NOW)
    values = {"category_status": CategoryStatus.SORTED.value, "confidence": 0.9, "category_error": None}
    async with unit_of_work() as db:
        stale_claim = await entry_repository.apply_categorizer_result(
            db, owner.user.id, entry.id, claimed_at=_NOW - timedelta(seconds=5), values=values,
        )
        current_claim = await entry_repository.apply_categorizer_result(
            db, owner.user.id, entry.id, claimed_at=_NOW, values=values,
        )
    assert stale_claim is False
    assert current_claim is True


async def test_a_result_never_overwrites_the_owners_move(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4())
    await _claim(owner.user.id, entry.id, _NOW)
    async with unit_of_work() as db:
        row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
        assert row is not None
        row.category_status = CategoryStatus.CORRECTED.value
        await entry_repository.save(db, row)
    async with unit_of_work() as db:
        applied = await entry_repository.apply_categorizer_result(
            db, owner.user.id, entry.id, claimed_at=_NOW,
            values={"category_status": CategoryStatus.SORTED.value},
        )
    assert applied is False


async def test_automatic_retries_stop_at_the_cap_and_skip_low_confidence(owner: SignedIn) -> None:
    capped, _ = await _insert(owner.user.id, uuid.uuid4())
    unsure, _ = await _insert(owner.user.id, uuid.uuid4())
    retryable, _ = await _insert(owner.user.id, uuid.uuid4())
    long_ago = _NOW - timedelta(hours=1)
    async with unit_of_work() as db:
        for entry, attempts, error in (
            (capped, MAX_AUTO_ATTEMPTS, "api_error"),
            (unsure, 1, CategorizerErrorCode.LOW_CONFIDENCE.value),
            (retryable, 1, "api_error"),
        ):
            row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
            assert row is not None
            row.category_status = CategoryStatus.FAILED.value
            row.category_attempts = attempts
            row.category_error = error
            row.category_attempted_at = long_ago
            await entry_repository.save(db, row)
        ids = await entry_repository.auto_retryable_ids(db, owner.user.id, now=_NOW, limit=10)
    assert ids == [retryable.id]
    # The owner can still ask for the capped and unsure ones.
    assert await _claim(owner.user.id, capped.id, _NOW, manual=True) is not None
    assert await _claim(owner.user.id, unsure.id, _NOW, manual=True) is not None


async def test_an_entry_keeps_one_correction_its_latest_move(owner: SignedIn) -> None:
    entry, _ = await _insert(owner.user.id, uuid.uuid4(), "camp stove fuel")
    async with unit_of_work() as db:
        lists = (await db.execute(select(QuickList).where(QuickList.user_id == owner.user.id))).scalars().all()
        first, second = [row for row in lists if not row.is_system][:2]
        row = await entry_repository.get_for_user(db, owner.user.id, entry.id)
        assert row is not None
        for target in (first, second):
            row.list_id = target.id
            row = await entry_repository.save(db, row)
            await category_correction_repository.replace_for_entry(db, category_correction_mapper.from_move(row))
        corrections = (
            await db.execute(select(CategoryCorrection).where(CategoryCorrection.entry_id == entry.id))
        ).scalars().all()
    assert [c.list_id for c in corrections] == [second.id]
    assert corrections[0].entry_text == "camp stove fuel"
