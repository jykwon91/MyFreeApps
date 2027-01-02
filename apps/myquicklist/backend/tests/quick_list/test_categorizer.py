"""The background categorizer, end to end: capture -> Claude (mocked HTTP only) -> the entry's list."""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx2
import pytest
from httpx import AsyncClient
from platform_shared.core.tracked_task import drain_tracked
from platform_shared.testing.fake_anthropic import FakeAnthropic, api_error, message_response, user_text_of
from quick_list_support import SignedIn, capture, choose, list_named, load_entry
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.categorizer_constants import (
    CATEGORIZER_MODEL,
    CATEGORY_ERROR_MAX_LENGTH,
    CONFIDENCE_THRESHOLD,
    MAX_AUTO_ATTEMPTS,
    MAX_CONCURRENT_CALLS,
)
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus
from app.core.starter_lists import UNSORTED_LIST_NAME
from app.db.session import unit_of_work
from app.models.quick_list.entry import Entry
from app.repositories.quick_list import entry_repository
from app.services.categorizer import categorizer_service

_GROCERIES = "Groceries"
_WATCH = "To watch and listen"


async def _capture_and_wait(http: AsyncClient, who: SignedIn, note: str) -> Entry:
    body = await capture(http, who, note)
    await drain_tracked()
    return await load_entry(body["id"])


async def test_a_confident_reply_sorts_the_entry_into_that_list(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.93)

    body = await capture(http, owner, "oat milk and eggs")
    assert body["category_status"] == CategoryStatus.PENDING
    await drain_tracked()

    entry = await load_entry(body["id"])
    assert entry.list_id == groceries.id
    assert entry.category_status == CategoryStatus.SORTED
    assert entry.confidence == pytest.approx(0.93)
    assert entry.category_error is None
    assert entry.category_attempts == 1

    sent = claude.requests[0]
    assert sent["model"] == CATEGORIZER_MODEL
    # Thinking would spend the small max_tokens and cut the answer off.
    assert sent["thinking"] == {"type": "disabled"}
    assert "oat milk and eggs" in claude.user_text()
    prompt = claude.system_prompt()
    assert str(groceries.id) in prompt
    assert "Food and household items" in prompt


async def test_the_consume_tag_is_kept_only_on_a_consume_list(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    watch = await list_named(owner.user.id, _WATCH)
    groceries = await list_named(owner.user.id, _GROCERIES)

    claude.reply = lambda _body: choose(watch.id, 0.9, "podcast")
    podcast = await _capture_and_wait(http, owner, "Hard Fork episode on AI agents")
    assert podcast.list_id == watch.id
    assert podcast.consume_tag == "podcast"

    claude.reply = lambda _body: choose(groceries.id, 0.9, "movie")
    bread = await _capture_and_wait(http, owner, "sourdough bread")
    assert bread.list_id == groceries.id
    assert bread.consume_tag is None


async def test_low_confidence_leaves_the_entry_in_unsorted_and_the_sweep_skips_it(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    claude.reply = lambda _body: choose(groceries.id, CONFIDENCE_THRESHOLD - 0.1)

    entry = await _capture_and_wait(http, owner, "that thing from yesterday")
    assert entry.list_id == unsorted.id
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == CategorizerErrorCode.LOW_CONFIDENCE
    assert entry.confidence == pytest.approx(CONFIDENCE_THRESHOLD - 0.1)

    await _make_retryable_now(entry.id)
    await http.get("/entries", headers=owner.headers)
    await drain_tracked()
    assert len(claude.requests) == 1


async def test_an_unsure_pick_is_kept_as_a_suggestion_the_owner_confirms_in_one_tap(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, CONFIDENCE_THRESHOLD - 0.1)

    entry = await _capture_and_wait(http, owner, "maybe more of those crackers")
    assert entry.suggested_list_id == groceries.id
    listed = await http.get("/entries", headers=owner.headers)
    assert listed.json()["items"][0]["suggested_list_id"] == str(groceries.id)

    confirmed = await http.patch(
        f"/entries/{entry.id}", json={"list_id": str(groceries.id)}, headers=owner.headers,
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["list_id"] == str(groceries.id)
    assert confirmed.json()["category_status"] == CategoryStatus.CORRECTED
    assert confirmed.json()["suggested_list_id"] is None


async def test_an_unsure_pick_of_unsorted_is_no_suggestion(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    claude.reply = lambda _body: choose(unsorted.id, CONFIDENCE_THRESHOLD - 0.1)

    entry = await _capture_and_wait(http, owner, "hmm")
    assert entry.category_error == CategorizerErrorCode.LOW_CONFIDENCE
    assert entry.suggested_list_id is None


async def test_a_confident_re_sort_clears_the_old_suggestion(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    camping = await list_named(owner.user.id, "Car camping ideas")
    claude.reply = lambda _body: choose(groceries.id, CONFIDENCE_THRESHOLD - 0.1)
    entry = await _capture_and_wait(http, owner, "stove")

    claude.reply = lambda _body: choose(camping.id, 0.95)
    edited = await http.patch(
        f"/entries/{entry.id}", json={"text": "camp stove fuel canister"}, headers=owner.headers,
    )
    assert edited.json()["suggested_list_id"] is None
    await drain_tracked()
    resorted = await load_entry(entry.id)
    assert resorted.list_id == camping.id
    assert resorted.suggested_list_id is None


async def test_an_api_error_leaves_the_entry_in_unsorted_and_logs_the_error_type(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, caplog: pytest.LogCaptureFixture,
) -> None:
    claude.reply = lambda _body: api_error(529, "overloaded_error")
    caplog.set_level(logging.WARNING)

    entry = await _capture_and_wait(http, owner, "try the new thai place")
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    assert entry.list_id == unsorted.id
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == "overloaded_error"

    warnings = [r.getMessage() for r in caplog.records if r.levelno >= logging.WARNING]
    assert any(
        "entry left on its current list" in line and "error_code=overloaded_error" in line and str(entry.id) in line
        for line in warnings
    ), warnings
    # The note itself never reaches the logs, at any level.
    assert not any("thai place" in record.getMessage() for record in caplog.records)


async def test_a_connection_failure_is_a_failed_entry_not_a_lost_one(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    def refuse(_body: dict[str, object]) -> httpx2.Response:
        raise httpx2.ConnectError("connection refused")

    claude.reply = refuse
    entry = await _capture_and_wait(http, owner, "call the dentist")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == "connection_error"
    assert entry.text == "call the dentist"


@pytest.mark.parametrize(
    ("reply_text", "error"),
    [
        ("I think groceries?", CategorizerErrorCode.UNPARSEABLE_REPLY),
        ('{"list_id": "not-a-uuid", "confidence": 0.9}', CategorizerErrorCode.UNPARSEABLE_REPLY),
        (f'{{"list_id": "{uuid.uuid4()}", "confidence": 0.9}}', CategorizerErrorCode.UNKNOWN_LIST),
    ],
    ids=["not-json", "bad-shape", "unknown-list"],
)
async def test_an_unusable_reply_leaves_the_entry_in_unsorted(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, reply_text: str, error: CategorizerErrorCode,
) -> None:
    claude.reply = lambda _body: message_response(reply_text)
    entry = await _capture_and_wait(http, owner, "something")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == error


async def test_without_an_api_key_the_entry_is_saved_and_marked_not_configured(
    http: AsyncClient, owner: SignedIn,
) -> None:
    entry = await _capture_and_wait(http, owner, "no key in this environment")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == CategorizerErrorCode.NOT_CONFIGURED


async def test_a_correction_is_shown_to_the_next_call_as_an_example(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    app_ideas = await list_named(owner.user.id, "App ideas")
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.8)

    wrong = await _capture_and_wait(http, owner, "pantry tracker that reads receipts")
    assert wrong.list_id == groceries.id
    moved = await http.patch(f"/entries/{wrong.id}", json={"list_id": str(app_ideas.id)}, headers=owner.headers)
    assert moved.status_code == 200

    await _capture_and_wait(http, owner, "fridge inventory app")
    prompt = claude.system_prompt()
    assert "pantry tracker that reads receipts" in prompt
    assert f"list_id {app_ideas.id}" in prompt
    assert "pantry tracker" not in claude.system_prompt(0)


async def test_a_users_prompt_holds_only_their_lists_and_corrections(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=stranger.headers)
    their_groceries = await list_named(stranger.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(their_groceries.id, 0.9)
    theirs = await _capture_and_wait(http, stranger, "their secret note")
    await http.patch(
        f"/entries/{theirs.id}",
        json={"list_id": str((await list_named(stranger.user.id, "App ideas")).id)},
        headers=stranger.headers,
    )

    # The owner's call is answered with the stranger's list id: it must not be accepted.
    mine = await _capture_and_wait(http, owner, "my note")
    prompt = claude.system_prompt()
    assert str(their_groceries.id) not in prompt
    assert "their secret note" not in prompt
    assert mine.category_status == CategoryStatus.FAILED
    assert mine.category_error == CategorizerErrorCode.UNKNOWN_LIST
    assert mine.list_id == (await list_named(owner.user.id, UNSORTED_LIST_NAME)).id


async def test_the_sweep_on_listing_retries_a_failed_entry(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    entry = await _capture_and_wait(http, owner, "milk")
    assert entry.category_status == CategoryStatus.FAILED

    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    # Straight after a failure the sweep waits out the retry gap.
    await http.get("/entries", headers=owner.headers)
    await drain_tracked()
    assert len(claude.requests) == 1

    await _make_retryable_now(entry.id)
    await http.get("/entries", headers=owner.headers)
    await drain_tracked()
    retried = await load_entry(entry.id)
    assert retried.category_status == CategoryStatus.SORTED
    assert retried.list_id == groceries.id
    assert retried.category_attempts == 2


async def test_a_manual_retry_runs_at_once_and_returns_pending(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    entry = await _capture_and_wait(http, owner, "eggs")
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)

    response = await http.post(f"/entries/{entry.id}/categorize", headers=owner.headers)
    assert response.status_code == 202
    assert response.json()["category_status"] == CategoryStatus.PENDING
    await drain_tracked()
    retried = await load_entry(entry.id)
    assert retried.list_id == groceries.id
    assert len(claude.requests) == 2


async def test_a_manual_retry_waits_for_a_slot_before_claiming(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    failed = await _capture_and_wait(http, owner, "queued retry")
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    claude.gate = asyncio.Event()
    claude.signal_at = MAX_CONCURRENT_CALLS
    for n in range(MAX_CONCURRENT_CALLS):
        await capture(http, owner, f"busy {n}")
    await asyncio.wait_for(claude.reached.wait(), timeout=5)

    assert (await http.post(f"/entries/{failed.id}/categorize", headers=owner.headers)).status_code == 202
    queued = await load_entry(failed.id)
    # Every slot is busy, so the retry hasn't claimed the entry yet, but it already reads as pending.
    assert queued.category_attempts == 1
    assert queued.category_status == CategoryStatus.PENDING
    assert queued.category_error is None
    assert queued.category_attempted_at is None
    listed = await http.get("/entries", params={"q": "queued retry"}, headers=owner.headers)
    assert listed.json()["items"][0]["category_status"] == CategoryStatus.PENDING

    claude.gate.set()
    await drain_tracked()
    done = await load_entry(failed.id)
    assert done.category_status == CategoryStatus.SORTED
    assert done.category_attempts == 2


async def test_repeated_retry_taps_queue_one_call(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    # One call slot, so queued retries run one after another. Each tap spawns a task, but
    # only the queued state can be claimed, so the later ones find FAILED and make no call.
    monkeypatch.setattr(categorizer_service, "_CALL_SLOTS", asyncio.Semaphore(1))
    claude.reply = lambda _body: api_error(500, "api_error")
    failed = await _capture_and_wait(http, owner, "tapped three times")
    claude.gate = asyncio.Event()
    claude.signal_at = 1
    await capture(http, owner, "holds the only slot")
    await asyncio.wait_for(claude.reached.wait(), timeout=5)
    before = len(claude.requests)

    for _tap in range(3):
        assert (await http.post(f"/entries/{failed.id}/categorize", headers=owner.headers)).status_code == 202
    claude.gate.set()
    await drain_tracked()

    assert len(claude.requests) == before + 1
    done = await load_entry(failed.id)
    assert done.category_status == CategoryStatus.FAILED
    assert done.category_attempts == 2


async def test_a_crashing_call_settles_the_entry_as_failed(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.WARNING)

    async def crash(_system: str, _note: str) -> None:
        raise RuntimeError("an error the wrapper doesn't know")

    monkeypatch.setattr(categorizer_service.categorizer_client, "request_categorization", crash)
    entry = await _capture_and_wait(http, owner, "secret words in a note")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == CategorizerErrorCode.UNKNOWN_FAILURE
    assert entry.category_attempted_at is not None
    warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING]
    assert any("error_type=RuntimeError" in message for message in warnings)
    assert not any("secret words" in message for message in warnings)


async def test_a_failed_result_write_settles_the_entry_as_failed(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    real_apply = entry_repository.apply_categorizer_result
    calls = 0

    async def fail_first_write(
        db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID, *, claimed_version: datetime, values: dict[str, Any],
        refund_attempt: bool,
    ) -> bool:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise ConnectionResetError("the database went away mid-write")
        return await real_apply(
            db, user_id, entry_id, claimed_version=claimed_version, values=values, refund_attempt=refund_attempt,
        )

    monkeypatch.setattr(entry_repository, "apply_categorizer_result", fail_first_write)
    entry = await _capture_and_wait(http, owner, "written twice")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error == CategorizerErrorCode.UNKNOWN_FAILURE


async def test_a_lost_retry_on_an_entry_past_the_cap_is_picked_up_by_the_sweep(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    entry = await _capture_and_wait(http, owner, "retry lost to a restart")
    async with unit_of_work() as db:
        await db.execute(update(Entry).where(Entry.id == entry.id).values(category_attempts=MAX_AUTO_ATTEMPTS))
        # The owner's retry is queued, then the process restarts before its task claims the entry.
        assert await entry_repository.queue_manual_retry(
            db, owner.user.id, entry.id, now=datetime.now(timezone.utc),
        ) is not None
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)

    await http.get("/entries", headers=owner.headers)
    await drain_tracked()
    swept = await load_entry(entry.id)
    assert swept.category_status == CategoryStatus.SORTED
    assert swept.list_id == groceries.id
    assert swept.category_attempts == MAX_AUTO_ATTEMPTS + 1


async def test_a_retried_unsure_entry_reads_pending_without_its_old_guess(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, CONFIDENCE_THRESHOLD - 0.1)
    entry = await _capture_and_wait(http, owner, "maybe crackers")
    claude.gate = asyncio.Event()

    response = await http.post(f"/entries/{entry.id}/categorize", headers=owner.headers)
    body = response.json()
    assert body["category_status"] == CategoryStatus.PENDING
    assert body["category_error"] is None
    assert body["suggested_list_id"] is None
    assert body["confidence"] is None

    claude.reply = lambda _body: choose(groceries.id, 0.95)
    claude.gate.set()
    await drain_tracked()
    assert (await load_entry(entry.id)).category_status == CategoryStatus.SORTED


async def test_a_manual_retry_leaves_a_sorted_entry_alone(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    entry = await _capture_and_wait(http, owner, "flour")

    response = await http.post(f"/entries/{entry.id}/categorize", headers=owner.headers)
    assert response.status_code == 202
    assert response.json()["category_status"] == CategoryStatus.SORTED
    await drain_tracked()
    assert len(claude.requests) == 1


async def test_a_manual_retry_of_another_users_entry_is_not_found(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await capture(http, stranger, "theirs")
    response = await http.post(f"/entries/{theirs['id']}/categorize", headers=owner.headers)
    assert response.status_code == 404


async def test_an_overlong_error_type_is_cut_to_fit_and_cleaned(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "Weird Error Type! " + "x" * 200)
    entry = await _capture_and_wait(http, owner, "anything")
    assert entry.category_status == CategoryStatus.FAILED
    assert entry.category_error is not None
    assert len(entry.category_error) <= CATEGORY_ERROR_MAX_LENGTH
    assert entry.category_error.startswith("weirderrortype")


async def test_an_entry_deleted_mid_call_stays_deleted(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, caplog: pytest.LogCaptureFixture,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    claude.gate = asyncio.Event()

    body = await capture(http, owner, "kale")
    await asyncio.wait_for(claude.called.wait(), timeout=5)
    assert (await http.delete(f"/entries/{body['id']}", headers=owner.headers)).status_code == 204
    claude.gate.set()
    await drain_tracked()

    assert await _entry_or_none(body["id"]) is None
    assert not [r for r in caplog.records if r.levelno >= logging.ERROR]


async def test_an_edit_made_mid_call_is_sorted_from_the_new_text(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    apps = await list_named(owner.user.id, "App ideas")

    def by_text(body: dict[str, object]) -> httpx2.Response:
        if "kale" in user_text_of(body):
            return choose(groceries.id, 0.95)
        return choose(apps.id, 0.95)

    claude.reply = by_text
    claude.gate = asyncio.Event()

    body = await capture(http, owner, "kael app")
    await asyncio.wait_for(claude.called.wait(), timeout=5)
    edited = await http.patch(f"/entries/{body['id']}", json={"text": "kale"}, headers=owner.headers)
    assert edited.status_code == 200
    assert edited.json()["category_status"] == CategoryStatus.PENDING
    claude.gate.set()
    await drain_tracked()

    entry = await load_entry(body["id"])
    assert entry.text == "kale"
    # The old text's result was dropped; the fresh attempt sorted the new text.
    assert entry.category_status == CategoryStatus.SORTED
    assert entry.list_id == groceries.id
    assert entry.category_attempts == 1
    assert [claude.user_text(0), claude.user_text(1)] == ["Document:\nkael app", "Document:\nkale"]
    # The fresh attempt waited for the old call instead of running beside it.
    assert claude.peak_in_flight == 1


async def test_new_text_on_a_sorted_entry_sorts_it_again(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    camping = await list_named(owner.user.id, "Car camping ideas")
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    entry = await _capture_and_wait(http, owner, "marshmallows")
    assert entry.list_id == groceries.id

    claude.reply = lambda _body: choose(camping.id, 0.9)
    await http.patch(f"/entries/{entry.id}", json={"text": "campfire marshmallow roasting spot"}, headers=owner.headers)
    await drain_tracked()
    resorted = await load_entry(entry.id)
    assert resorted.list_id == camping.id
    assert resorted.category_status == CategoryStatus.SORTED
    assert len(claude.requests) == 2


async def test_a_re_sort_onto_a_plain_list_clears_the_consume_tag(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    await http.get("/lists", headers=owner.headers)
    watch = await list_named(owner.user.id, _WATCH)
    apps = await list_named(owner.user.id, "App ideas")
    claude.reply = lambda _body: choose(watch.id, 0.9, "podcast")
    entry = await _capture_and_wait(http, owner, "Acquired episode")
    assert entry.consume_tag == "podcast"

    claude.reply = lambda _body: choose(apps.id, 0.9, "podcast")
    await http.patch(f"/entries/{entry.id}", json={"text": "an app that summarises podcasts"}, headers=owner.headers)
    await drain_tracked()
    resorted = await load_entry(entry.id)
    assert resorted.list_id == apps.id
    assert resorted.consume_tag is None


async def test_text_edits_stop_at_their_budget(http: AsyncClient, owner: SignedIn, claude: FakeAnthropic) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.9)
    entry = await _capture_and_wait(http, owner, "edit 0")
    allowed = 2
    for _ in range(rate_limit.text_edit_limiter.max_attempts - allowed):
        rate_limit.text_edit_limiter.check(str(owner.user.id))

    statuses = []
    for n in range(1, allowed + 3):
        response = await http.patch(f"/entries/{entry.id}", json={"text": f"edit {n}"}, headers=owner.headers)
        statuses.append(response.status_code)
        await drain_tracked()
    assert statuses == [200] * allowed + [429] * 2
    # One call for the capture, one per edit the budget allowed, none for the refused ones.
    assert len(claude.requests) == 1 + allowed
    assert (await load_entry(entry.id)).text == f"edit {allowed}"
    # A PATCH without text isn't charged.
    assert (await http.patch(f"/entries/{entry.id}", json={"done": True}, headers=owner.headers)).status_code == 200


async def test_new_text_on_a_corrected_entry_keeps_the_owners_list(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    entry = await _capture_and_wait(http, owner, "tarp")
    camping = await list_named(owner.user.id, "Car camping ideas")
    await http.patch(f"/entries/{entry.id}", json={"list_id": str(camping.id)}, headers=owner.headers)
    calls = len(claude.requests)
    await http.patch(f"/entries/{entry.id}", json={"text": "big tarp"}, headers=owner.headers)
    await drain_tracked()
    kept = await load_entry(entry.id)
    assert kept.list_id == camping.id
    assert kept.category_status == CategoryStatus.CORRECTED
    assert len(claude.requests) == calls


async def test_a_corrections_example_uses_the_entrys_current_text(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    entry = await _capture_and_wait(http, owner, "old wording")
    apps = await list_named(owner.user.id, "App ideas")
    await http.patch(f"/entries/{entry.id}", json={"list_id": str(apps.id)}, headers=owner.headers)
    await http.patch(f"/entries/{entry.id}", json={"text": "new wording"}, headers=owner.headers)

    await _capture_and_wait(http, owner, "another")
    prompt = claude.system_prompt()
    assert "new wording" in prompt
    assert "old wording" not in prompt


async def test_concurrent_calls_are_capped(http: AsyncClient, owner: SignedIn, claude: FakeAnthropic) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, _GROCERIES)
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    claude.gate = asyncio.Event()
    claude.signal_at = MAX_CONCURRENT_CALLS

    total = MAX_CONCURRENT_CALLS + 3
    for n in range(total):
        await capture(http, owner, f"item {n}")
    # Every capture's task has started; the cap's worth of calls are held at the gate.
    await asyncio.wait_for(claude.reached.wait(), timeout=5)
    assert claude.in_flight == MAX_CONCURRENT_CALLS
    claude.gate.set()
    await drain_tracked()
    assert claude.peak_in_flight == MAX_CONCURRENT_CALLS
    assert len(claude.requests) == total


async def _entry_or_none(entry_id: str) -> Entry | None:
    async with unit_of_work() as db:
        return (await db.execute(select(Entry).where(Entry.id == uuid.UUID(entry_id)))).scalar_one_or_none()


async def _make_retryable_now(entry_id: uuid.UUID) -> None:
    """Age the last attempt past the retry gap, as if it ran a while ago."""
    long_ago = datetime.now(timezone.utc) - timedelta(hours=1)
    async with unit_of_work() as db:
        await db.execute(update(Entry).where(Entry.id == entry_id).values(category_attempted_at=long_ago))
