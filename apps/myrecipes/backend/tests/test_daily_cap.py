"""The per-user daily cap on Claude calls: photo import, discovery search and reading a result."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from sqlalchemy import text

from app.core.config import settings
from app.core.daily_cap_messages import DAILY_CAP_REACHED_DETAIL
from app.db.session import unit_of_work
from app.services.recipe import daily_cap_service
from app.services.recipe import discovery_service as ds
from app.services.user import account_deletion_service
from recipe_photo_helpers import GOOD_RECIPE, mock_extraction, photo_files
from test_recipe_discovery import _GOOD_DETAIL, _GOOD_RESULTS, _mock_research


@pytest_asyncio.fixture(autouse=True)
async def _clean_counters() -> AsyncIterator[None]:
    yield
    async with unit_of_work() as db:
        await db.execute(text("DELETE FROM daily_usage_counters WHERE bucket LIKE 'myrecipes:user:%'"))


async def _usage(user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        return await get_daily_usage(db, bucket=daily_cap_service.user_bucket(user_id))


async def test_a_spent_day_refuses_the_next_call_and_counts_nothing_more(
    user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_ai_cap", 2)
    _mock_research(monkeypatch, data=_GOOD_RESULTS)
    user = await user_factory()
    async with await as_user(user) as authed:
        for _ in range(2):
            assert (await authed.post("/discovery/search", json={"query": "flan"})).status_code == 200
        refused = await authed.post("/discovery/search", json={"query": "flan"})

    assert refused.status_code == 429
    assert refused.json()["detail"] == DAILY_CAP_REACHED_DETAIL
    assert await _usage(uuid.UUID(user["id"])) == 2


async def test_search_detail_and_photo_import_share_one_daily_budget(
    user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_ai_cap", 3)
    research = _mock_research(monkeypatch, data=_GOOD_RESULTS)
    mock_extraction(monkeypatch, data=GOOD_RECIPE)

    async def _safe(_url: str) -> None:
        return None

    monkeypatch.setattr(ds, "assert_url_safe", _safe)
    user = await user_factory()
    async with await as_user(user) as authed:
        assert (await authed.post("/discovery/search", json={"query": "flan"})).status_code == 200
        research._data = _GOOD_DETAIL
        detail = await authed.post("/discovery/detail", json={"url": "https://www.seriouseats.com/flan", "title": "Flan"})
        assert detail.status_code == 200, detail.text
        assert (await authed.post("/recipes/extract", files=photo_files())).status_code == 200
        assert (await authed.post("/discovery/search", json={"query": "flan"})).status_code == 429
        assert (await authed.post("/discovery/detail", json={"url": "https://www.seriouseats.com/flan", "title": "Flan"})).status_code == 429
        assert (await authed.post("/recipes/extract", files=photo_files())).status_code == 429


async def test_a_rejected_upload_is_not_charged(user_factory, as_user, monkeypatch: pytest.MonkeyPatch) -> None:
    mock_extraction(monkeypatch, data=GOOD_RECIPE)
    user = await user_factory()
    async with await as_user(user) as authed:
        empty = await authed.post("/recipes/extract", files={"file": ("a.png", b"", "image/png")})
    assert empty.status_code == 422
    assert await _usage(uuid.UUID(user["id"])) == 0


async def test_the_cap_is_per_user(user_factory, as_user, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "daily_ai_cap", 1)
    _mock_research(monkeypatch, data=_GOOD_RESULTS)
    first, second = await user_factory(), await user_factory()
    async with await as_user(first) as one:
        assert (await one.post("/discovery/search", json={"query": "flan"})).status_code == 200
        assert (await one.post("/discovery/search", json={"query": "flan"})).status_code == 429
    async with await as_user(second) as two:
        assert (await two.post("/discovery/search", json={"query": "flan"})).status_code == 200


async def test_a_review_account_gets_the_lower_cap(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "daily_ai_cap", 5)
    monkeypatch.setattr(settings, "review_user_daily_cap", 1)
    ordinary, reviewer = uuid.uuid4(), uuid.uuid4()
    async with unit_of_work() as db:
        await db.execute(
            text("INSERT INTO users (id, email, hashed_password, is_active, is_verified, is_superuser) "
                 "VALUES (:id, :email, 'x', true, true, false)"),
            {"id": reviewer, "email": f"cap-{reviewer.hex[:8]}@example.com"},
        )
        await review_account_repo.mark(db, reviewer)
    try:
        async with unit_of_work() as db:
            assert await daily_cap_service.try_charge(db, reviewer) is True
            assert await daily_cap_service.try_charge(db, reviewer) is False
            assert await daily_cap_service.try_charge(db, ordinary) is True
            assert await daily_cap_service.try_charge(db, ordinary) is True
    finally:
        async with unit_of_work() as db:
            await db.execute(text("DELETE FROM users WHERE id = :id"), {"id": reviewer})


async def test_prepare_deletion_removes_the_users_counters(user_factory, as_user, monkeypatch: pytest.MonkeyPatch) -> None:
    _mock_research(monkeypatch, data=_GOOD_RESULTS)
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    async with await as_user(user) as authed:
        assert (await authed.post("/discovery/search", json={"query": "flan"})).status_code == 200
    assert await _usage(user_id) == 1

    async with unit_of_work() as db:
        await account_deletion_service.prepare_deletion(db, type("U", (), {"id": user_id})())
    assert await _usage(user_id) == 0


def test_a_cap_below_one_is_refused() -> None:
    from pydantic import ValidationError

    from app.core.config import Settings

    with pytest.raises(ValidationError):
        Settings(daily_ai_cap=0)
    with pytest.raises(ValidationError):
        Settings(review_user_daily_cap=0)

