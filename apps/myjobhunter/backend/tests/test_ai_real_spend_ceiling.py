"""Real Claude cost is counted, and the global ceiling stops new calls once real spend reaches it.

Real Postgres counters; the Anthropic SDK call is stubbed at ``create_with_backoff`` so the
reply's token usage drives the recorded cost through the real ``claude_service`` path.
"""
from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock, patch

import anthropic
import httpx
import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.extraction import ExtractionError
from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_GLOBAL_QUOTA_CODE,
    AI_MAX_CALL_WEIGHT,
    DISCOVERY_SCORE_COST_MICRO_USD,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    REAL_SPEND_BUCKET,
    AiCallKind,
)
from app.core.claude_cost import claude_cost_usd
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.db.session import unit_of_work
from app.models.user.user import User
from app.services.ai_usage import ai_quota_service
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.extraction import claude_service
from tests.ai_budget_fixtures import charge_for
from tests.fixture_types import UserFactory

_UNIT_USD = 0.05
_ANALYZE_MICRO = AI_CALL_WEIGHTS[AiCallKind.ANALYZE] * round(_UNIT_USD * MICRO_USD_PER_USD)
_CEILING_USD = 10 * AI_MAX_CALL_WEIGHT * _UNIT_USD
_CEILING_MICRO = round(_CEILING_USD * MICRO_USD_PER_USD)


@pytest.fixture(autouse=True)
async def _today_with_empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(ai_quota_service, "utc_today", utc_today)
    monkeypatch.setattr(settings, "ai_estimated_cost_usd_per_unit", _UNIT_USD)
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT * 100)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", _CEILING_USD)
    await db.execute(delete(DailyUsageCounter).where(DailyUsageCounter.day == utc_today()))
    await db.commit()


def _reply(**usage: int) -> anthropic.types.Message:
    return anthropic.types.Message.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-sonnet-4-6",
        "content": [{"type": "text", "text": "{}"}], "stop_reason": "end_turn", "stop_sequence": None,
        "usage": usage,
    })


async def _spend(micro_usd: int) -> None:
    async with unit_of_work() as db:
        await try_consume_daily_quota_amount(db, bucket=REAL_SPEND_BUCKET, cap=2**31 - 1, amount=micro_usd, day=utc_today())


async def _used(db: AsyncSession, bucket: str) -> int:
    return await get_daily_usage(db, bucket=bucket, today=utc_today())


async def _call(user_id: uuid.UUID, reply: anthropic.types.Message) -> Any:
    with patch.object(claude_service, "create_with_backoff", AsyncMock(return_value=reply)):
        return await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="job_analysis", user_id=user_id,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge_for(user_id, AiCallKind.ANALYZE),
        )


async def test_every_reply_adds_its_real_cost(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    first = _reply(input_tokens=12_000, output_tokens=3_000, cache_read_input_tokens=2_000)
    second = _reply(input_tokens=500, output_tokens=8_192, cache_creation_input_tokens=2_900)
    await _call(user_id, first)
    await _call(user_id, second)
    expected = round(claude_cost_usd(first.usage) * MICRO_USD_PER_USD) + round(claude_cost_usd(second.usage) * MICRO_USD_PER_USD)
    assert await _used(db, REAL_SPEND_BUCKET) == expected > 0


async def test_a_call_that_never_got_a_reply_adds_nothing(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    error = anthropic.APIConnectionError(request=httpx.Request("POST", "https://api.anthropic.com"))
    with patch.object(claude_service, "create_with_backoff", AsyncMock(side_effect=error)), pytest.raises(ExtractionError):
        await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="job_analysis", user_id=user_id,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge_for(user_id, AiCallKind.ANALYZE),
        )
    assert await _used(db, REAL_SPEND_BUCKET) == 0


async def test_real_spend_at_the_ceiling_refuses_a_call_the_estimate_would_allow(db: AsyncSession) -> None:
    await _spend(_CEILING_MICRO - _ANALYZE_MICRO + 1)
    user_id = uuid.uuid4()
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    assert await _used(db, ai_quota_service.user_bucket(user_id)) == 0, "the user charge rolls back"
    assert await _used(db, GLOBAL_BUCKET) == 0


async def test_real_spend_just_under_the_ceiling_still_allows_the_call(db: AsyncSession) -> None:
    await _spend(_CEILING_MICRO - _ANALYZE_MICRO)
    await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
    assert await _used(db, GLOBAL_BUCKET) == _ANALYZE_MICRO


async def test_discovery_scoring_stops_at_real_spend_too() -> None:
    await _spend(_CEILING_MICRO - DISCOVERY_SCORE_COST_MICRO_USD + 1)
    assert await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6) is None


async def test_the_superusers_reserve_applies_to_real_spend(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    reserved_usd = 2 * AI_MAX_CALL_WEIGHT * _UNIT_USD
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", reserved_usd)
    await _spend(_CEILING_MICRO - round(reserved_usd * MICRO_USD_PER_USD))
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
    owner = await user_factory()
    await db.execute(update(User).where(User.id == uuid.UUID(owner["id"])).values(is_superuser=True))
    await db.commit()
    await ai_quota_service.reserve(uuid.UUID(owner["id"]), AiCallKind.ANALYZE)
