"""The per-user daily cap on categorizer calls: boundary, retries, review accounts, account deletion."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import update
from platform_shared.core.tracked_task import drain_tracked
from platform_shared.repositories import daily_quota_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from platform_shared.testing.fake_anthropic import FakeAnthropic, api_error
from quick_list_support import PASSWORD, SignedIn, capture, choose, list_named, load_entry

from app.core.categorizer_constants import MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus
from app.core.config import Settings, settings
from app.core.permissions import current_strict_superuser
from app.db.session import unit_of_work
from app.main import app
from app.models.quick_list.entry import Entry
from app.services.categorizer import categorizer_service, daily_cap_service


async def _used(who: SignedIn) -> int:
    async with unit_of_work() as db:
        return await get_daily_usage(db, bucket=daily_cap_service.user_bucket(who.user.id))


async def _capture_and_wait(http: AsyncClient, who: SignedIn, note: str) -> Entry:
    body = await capture(http, who, note)
    await drain_tracked()
    return await load_entry(body["id"])


async def test_calls_stop_at_the_cap_and_the_entry_is_left_failed(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_categorize_cap", 2)
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, "Groceries")
    claude.reply = lambda _body: choose(groceries.id, 0.95)

    first = await _capture_and_wait(http, owner, "oat milk")
    second = await _capture_and_wait(http, owner, "eggs")
    third = await _capture_and_wait(http, owner, "bread")

    assert first.category_status == second.category_status == CategoryStatus.SORTED
    assert third.category_status == CategoryStatus.FAILED
    assert third.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    assert len(claude.requests) == 2
    assert await _used(owner) == 2


async def test_a_capped_entry_is_never_charged_again_by_retries(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_categorize_cap", 1)
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, "Groceries")
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    await _capture_and_wait(http, owner, "oat milk")
    capped = await _capture_and_wait(http, owner, "eggs")
    assert capped.category_error == CategorizerErrorCode.DAILY_CAP_REACHED

    for _ in range(3):
        response = await http.post(f"/entries/{capped.id}/categorize", headers=owner.headers)
        assert response.status_code == 202
        await drain_tracked()

    after = await load_entry(capped.id)
    assert after.category_status == CategoryStatus.FAILED
    assert after.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    assert len(claude.requests) == 1
    assert await _used(owner) == 1


async def test_a_cap_of_zero_turns_the_categorizer_off(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_categorize_cap", 0)
    entry = await _capture_and_wait(http, owner, "oat milk")
    assert entry.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    assert claude.requests == []
    assert await _used(owner) == 0


async def test_each_call_is_one_unit_even_when_claude_fails(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(529, "overloaded_error")
    await _capture_and_wait(http, owner, "oat milk")
    assert await _used(owner) == 1


async def test_a_review_account_gets_its_own_lower_cap(
    http: AsyncClient, reviewer: SignedIn, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "review_user_daily_cap", 1)
    monkeypatch.setattr(settings, "daily_categorize_cap", 5)
    await http.get("/lists", headers=reviewer.headers)
    groceries = await list_named(reviewer.user.id, "Groceries")
    claude.reply = lambda _body: choose(groceries.id, 0.95)

    first = await _capture_and_wait(http, reviewer, "oat milk")
    second = await _capture_and_wait(http, reviewer, "eggs")
    assert first.category_status == CategoryStatus.SORTED
    assert second.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    # The operator's own bucket is separate and still has room.
    assert await _used(owner) == 0


async def test_deleting_the_account_through_the_route_removes_its_daily_counter(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    await _capture_and_wait(http, owner, "oat milk")
    assert await _used(owner) == 1

    response = await http.request(
        "DELETE",
        "/users/me",
        json={"password": PASSWORD, "confirm_email": owner.user.email},
        headers=owner.headers,
    )

    assert response.status_code == 204, response.text
    assert await _used(owner) == 0


async def test_an_admin_deleting_the_account_removes_its_daily_counter(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn, claude: FakeAnthropic,
) -> None:
    claude.reply = lambda _body: api_error(500, "api_error")
    await _capture_and_wait(http, stranger, "oat milk")
    assert await _used(stranger) == 1

    # The route's gate wants a fresh sign-in and a TOTP code; the deletion is what is under test.
    app.dependency_overrides[current_strict_superuser] = lambda: owner.user
    try:
        response = await http.delete(f"/users/{stranger.user.id}", headers=owner.headers)
    finally:
        app.dependency_overrides.pop(current_strict_superuser, None)

    assert response.status_code == 204, response.text
    assert await _used(stranger) == 0


async def _age_claims(user: SignedIn) -> None:
    """Make the entries' last claim old enough for the sweep to take them again."""
    async with unit_of_work() as db:
        await db.execute(
            update(Entry)
            .where(Entry.user_id == user.user.id)
            .values(category_attempted_at=datetime.now(timezone.utc) - timedelta(hours=1))
        )


async def test_sweeps_against_a_spent_cap_use_no_attempts_and_the_note_sorts_the_next_day(
    http: AsyncClient, owner: SignedIn, claude: FakeAnthropic, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_categorize_cap", 1)
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, "Groceries")
    claude.reply = lambda _body: choose(groceries.id, 0.95)
    await _capture_and_wait(http, owner, "oat milk")
    capped = await _capture_and_wait(http, owner, "eggs")
    assert capped.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    attempts = capped.category_attempts

    # More sweeps than MAX_AUTO_ATTEMPTS: each re-claims the capped entry and is refused.
    for _ in range(MAX_AUTO_ATTEMPTS + 2):
        await _age_claims(owner)
        await categorizer_service._sweep(owner.user.id)

    still = await load_entry(capped.id)
    assert still.category_error == CategorizerErrorCode.DAILY_CAP_REACHED
    assert still.category_attempts == attempts
    assert len(claude.requests) == 1

    tomorrow = daily_quota_repo.utc_today() + timedelta(days=1)
    monkeypatch.setattr(daily_quota_repo, "utc_today", lambda: tomorrow)
    await _age_claims(owner)
    await categorizer_service._sweep(owner.user.id)

    sorted_now = await load_entry(capped.id)
    assert sorted_now.category_status == CategoryStatus.SORTED
    assert sorted_now.list_id == groceries.id
    assert len(claude.requests) == 2


def test_a_cap_below_one_stops_the_app_booting() -> None:
    valid = Settings()
    assert valid.daily_categorize_cap >= 1 and valid.review_user_daily_cap >= 1
    for field in ("daily_categorize_cap", "review_user_daily_cap"):
        for value in (0, -5):
            with pytest.raises(ValidationError) as raised:
                Settings(**{field: value})
            assert [error["loc"] for error in raised.value.errors()] == [(field,)]
