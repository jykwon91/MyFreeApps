"""The top of the global AI ceiling is kept for superusers (``AI_SUPERUSER_RESERVED_DAILY_SPEND_USD``).

Real Postgres, real routes and auth, mode ``everyone``: ordinary users filling the shared part
of the ceiling get the capacity 429 while a superuser can still spend, and discovery scoring
stops the same way. The flag comes from the user row, never from the request.
"""
from __future__ import annotations

import asyncio
import uuid
from contextlib import ExitStack
from datetime import date
from typing import Any

import pytest
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from pydantic import ValidationError
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_GLOBAL_QUOTA_CODE,
    AI_MAX_CALL_WEIGHT,
    DISCOVERY_SCORE_COST_MICRO_USD,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    AiCallKind,
)
from app.core.config import Settings, settings
from app.models.user.user import User
from app.services.ai_usage import ai_quota_service
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from tests.ai_route_cases import ROUTE_BY_ID, post_to_route, stub_route
from tests.fixture_types import AsUser, UserFactory

_DAY = date(2031, 3, 4)
_UNIT_USD = 0.05
_ANALYZE = ROUTE_BY_ID["analyze"]
_ANALYZE_USD = AI_CALL_WEIGHTS[AiCallKind.ANALYZE] * _UNIT_USD


@pytest.fixture(autouse=True)
def _ceiling_of_three_analyses_with_one_reserved(monkeypatch: pytest.MonkeyPatch) -> None:
    """Room for three analyses in all; the third is the superusers'."""
    monkeypatch.setattr(ai_quota_service, "utc_today", lambda: _DAY)
    monkeypatch.setattr(settings, "ai_features_mode", "everyone")
    monkeypatch.setattr(settings, "ai_estimated_cost_usd_per_unit", _UNIT_USD)
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT * 10)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 3 * _ANALYZE_USD)
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", _ANALYZE_USD)


async def _user(db: AsyncSession, user_factory: UserFactory, *, superuser: bool) -> dict[str, Any]:
    user = await user_factory()
    await db.execute(update(User).where(User.id == uuid.UUID(user["id"])).values(is_superuser=superuser))
    await db.commit()
    return user


async def _global_used(db: AsyncSession) -> int:
    return await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=_DAY)


async def _analyze(as_user: AsUser, user: dict[str, Any]) -> tuple[bool, Any, int]:
    """(charged, body, Claude calls). The stubbed analysis fails after Claude ran, so a charged call is a 502."""
    with ExitStack() as stack:
        paid = stub_route(_ANALYZE, stack, error=_ANALYZE.spent_error)
        async with await as_user(user) as authed:
            response = await post_to_route(authed, _ANALYZE)
    assert response.status_code in (429, 502), response.text
    return response.status_code == 502, response.json(), paid.await_count


async def test_ordinary_users_stop_short_of_the_reserve_and_a_superuser_spends_it(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    first = await _user(db, user_factory, superuser=False)
    second = await _user(db, user_factory, superuser=False)
    owner = await _user(db, user_factory, superuser=True)

    assert (await _analyze(as_user, first))[0]
    assert (await _analyze(as_user, second))[0]
    charged, body, claude_calls = await _analyze(as_user, first)
    assert not charged
    assert body["detail"]["code"] == AI_GLOBAL_QUOTA_CODE
    assert claude_calls == 0, "a refused call reached Claude"

    charged, _, claude_calls = await _analyze(as_user, owner)
    assert (charged, claude_calls) == (True, 1)
    assert await _global_used(db) == round(3 * _ANALYZE_USD * MICRO_USD_PER_USD)

    charged, body, _ = await _analyze(as_user, owner)
    assert (charged, body["detail"]["code"]) == (False, AI_GLOBAL_QUOTA_CODE), "the whole ceiling is spent"


async def test_a_superuser_is_not_held_to_the_shared_part(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    owner = await _user(db, user_factory, superuser=True)
    charged = [(await _analyze(as_user, owner))[0] for _ in range(4)]
    assert charged == [True, True, True, False]


async def test_concurrent_ordinary_reservations_never_reach_the_reserve(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    users = [uuid.UUID((await _user(db, user_factory, superuser=False))["id"]) for _ in range(6)]
    results = await asyncio.gather(
        *(ai_quota_service.reserve(user_id, AiCallKind.ANALYZE) for user_id in users), return_exceptions=True,
    )
    assert sum(isinstance(r, AiQuotaExceeded) for r in results) == 4
    assert await _global_used(db) == round(2 * _ANALYZE_USD * MICRO_USD_PER_USD)


async def test_an_unknown_user_id_gets_only_the_shared_part(db: AsyncSession) -> None:
    for _ in range(2):
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
    assert refused.value.code == AI_GLOBAL_QUOTA_CODE


async def test_ordinary_discovery_scoring_stops_at_the_shared_part(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    postings = 5
    ceiling_usd = postings * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", ceiling_usd)
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", 2 * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD)
    budget = postings * DISCOVERY_SCORE_COST_MICRO_USD
    scorer = uuid.UUID((await _user(db, user_factory, superuser=False))["id"])
    owner = uuid.UUID((await _user(db, user_factory, superuser=True))["id"])

    ordinary = [await ai_quota_service.reserve_discovery_posting(scorer, user_cap_micro_usd=budget) for _ in range(postings)]
    assert [bool(r) for r in ordinary] == [True, True, True, False, False]
    owners = [await ai_quota_service.reserve_discovery_posting(owner, user_cap_micro_usd=budget) for _ in range(3)]
    assert [bool(r) for r in owners] == [True, True, False]


def test_the_default_keeps_five_dollars_for_superusers() -> None:
    assert Settings.model_fields["ai_superuser_reserved_daily_spend_usd"].default == 5.0


@pytest.mark.parametrize("reserved", [24.0, 25.0, 30.0])
def test_a_reserve_that_leaves_ordinary_users_less_than_one_call_stops_the_app(reserved: float) -> None:
    with pytest.raises(ValidationError, match="AI_SUPERUSER_RESERVED_DAILY_SPEND_USD"):
        Settings(ai_global_daily_spend_usd=25.0, ai_superuser_reserved_daily_spend_usd=reserved)


def test_a_zero_ceiling_still_switches_ai_off_whatever_the_reserve() -> None:
    assert Settings(ai_global_daily_spend_usd=0.0, ai_superuser_reserved_daily_spend_usd=5.0).ai_global_daily_spend_usd == 0
