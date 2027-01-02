"""The per-user daily caps kept in daily_usage_counters, and their removal with the account."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import SignedIn
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.usage_bucket import UsageBucket
from app.db.session import unit_of_work
from app.services.food_log import daily_cap_service


async def _usage(who: SignedIn, bucket: UsageBucket) -> int:
    async with unit_of_work() as db:
        return await get_daily_usage(db, bucket=daily_cap_service.bucket_for(who.user.id, bucket))


def test_the_buckets_are_per_user_and_per_action() -> None:
    user_id = uuid.UUID("11111111-1111-1111-1111-111111111111")
    assert daily_cap_service.bucket_for(user_id, UsageBucket.PLACES) == f"myfoodlog:user:{user_id}:places"
    assert daily_cap_service.bucket_for(user_id, UsageBucket.EXTRACT) == f"myfoodlog:user:{user_id}:extract"


async def test_each_bucket_stops_at_its_own_cap(owner: SignedIn, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 2)
    monkeypatch.setattr(settings, "daily_extract_cap", 1)

    async with unit_of_work() as db:
        places = [await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.PLACES) for _ in range(3)]
        extract = [await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.EXTRACT) for _ in range(2)]

    assert places == [True, True, False]
    assert extract == [True, False]
    assert await _usage(owner, UsageBucket.PLACES) == 2
    assert await _usage(owner, UsageBucket.EXTRACT) == 1


async def test_a_refused_charge_changes_nothing(owner: SignedIn, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 1)

    async with unit_of_work() as db:
        await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.PLACES)
        await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.PLACES)

    assert await _usage(owner, UsageBucket.PLACES) == 1


async def test_a_review_account_has_the_lower_caps_for_both_buckets(owner: SignedIn, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 50)
    monkeypatch.setattr(settings, "daily_extract_cap", 50)
    monkeypatch.setattr(settings, "review_user_daily_places_cap", 1)
    monkeypatch.setattr(settings, "review_user_daily_extract_cap", 2)
    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, owner.user.id)

    async with unit_of_work() as db:
        places = [await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.PLACES) for _ in range(2)]
        extract = [await daily_cap_service.try_charge(db, owner.user.id, UsageBucket.EXTRACT) for _ in range(3)]

    assert places == [True, False]
    assert extract == [True, True, False]


async def test_delete_for_user_removes_every_bucket_and_only_that_users(owner: SignedIn, stranger: SignedIn) -> None:
    async with unit_of_work() as db:
        for who in (owner, stranger):
            await daily_cap_service.try_charge(db, who.user.id, UsageBucket.PLACES)
            await daily_cap_service.try_charge(db, who.user.id, UsageBucket.EXTRACT)

    async with unit_of_work() as db:
        await daily_cap_service.delete_for_user(db, owner.user.id)

    assert await _usage(owner, UsageBucket.PLACES) == 0
    assert await _usage(owner, UsageBucket.EXTRACT) == 0
    assert await _usage(stranger, UsageBucket.PLACES) == 1
