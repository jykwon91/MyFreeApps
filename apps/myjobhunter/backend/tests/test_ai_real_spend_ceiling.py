"""Real Claude cost is counted, and the global ceiling stops new calls once real spend reaches it.

Real Postgres counters; the Anthropic SDK call is stubbed at ``create_with_backoff`` so the
reply's token usage drives the recorded cost through the real ``claude_service`` path.
"""
from __future__ import annotations

import asyncio
import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import httpx
import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.extraction import ExtractionError
from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy import delete, func, select, update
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
from app.core.ai_quota_messages import AI_CAPACITY_STORED_MESSAGE
from app.core.config import settings
from app.db.session import unit_of_work
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.system.extraction_log import ExtractionLog
from app.models.user.user import User
from app.services.ai_usage import ai_access_service, ai_quota_service, claude_call_tracker
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.discovery import discovery_score_service
from app.services.extraction import claude_service
from app.services.extraction.ai_failure import user_failure_message
from tests.ai_budget_fixtures import charge_for
from tests.fixture_types import UserFactory

_UNIT_USD = 0.05
_ANALYZE_MICRO = AI_CALL_WEIGHTS[AiCallKind.ANALYZE] * round(_UNIT_USD * MICRO_USD_PER_USD)
_CEILING_USD = 10 * AI_MAX_CALL_WEIGHT * _UNIT_USD
_CEILING_MICRO = round(_CEILING_USD * MICRO_USD_PER_USD)
# Bound at import, before conftest's function-scoped fixture replaces it with a no-op.
_REAL_SCORE = discovery_score_service.score_user_inbox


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


# --- billed failures, and the check right before every call ----------------------------------------


async def test_a_billed_reply_that_fails_to_parse_is_counted_once(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    truncated = _reply(input_tokens=9_000, output_tokens=8_192)
    truncated.content[0].text = '{"verdict": "app'
    truncated.stop_reason = "max_tokens"
    with pytest.raises(ValueError):
        await _call(user_id, truncated)
    assert await _used(db, REAL_SPEND_BUCKET) == round(claude_cost_usd(truncated.usage) * MICRO_USD_PER_USD) > 100_000
    errors = (await db.execute(
        select(func.count()).select_from(ExtractionLog).where(ExtractionLog.status == "error"),
    )).scalar_one()
    assert errors == 1


async def test_each_concurrent_job_makes_at_most_one_call_past_the_ceiling(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """Ten jobs of three calls each start one micro-dollar under the ceiling: each gets its first
    call (in flight together), then every later call is refused before it is sent."""
    await _spend(_CEILING_MICRO - 1)
    user_id = uuid.UUID((await user_factory())["id"])
    reply = _reply(input_tokens=10_000, output_tokens=1_000)
    sent = 0

    async def _create(*_a: object, **_kw: object) -> anthropic.types.Message:
        nonlocal sent
        sent += 1
        await asyncio.sleep(0)  # every job's first call is in flight before any reply lands
        return reply

    async def _job() -> int:
        made = 0
        for _ in range(3):
            await claude_service.call_claude(
                system_prompt="s", user_content="u", context_type="job_analysis", user_id=user_id,
                retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge_for(user_id, AiCallKind.ANALYZE),
            )
            made += 1
        return made

    with patch.object(claude_service, "create_with_backoff", AsyncMock(side_effect=_create)):
        results = await asyncio.gather(*(_job() for _ in range(10)), return_exceptions=True)

    assert all(isinstance(r, AiQuotaExceeded) and r.code == AI_GLOBAL_QUOTA_CODE for r in results)
    assert sent == 10
    one_call = round(claude_cost_usd(reply.usage) * MICRO_USD_PER_USD)
    assert await _used(db, REAL_SPEND_BUCKET) == _CEILING_MICRO - 1 + 10 * one_call


async def test_a_job_that_hits_the_ceiling_mid_way_stops_and_keeps_its_spent_charge(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """A preparation's charge pays for many calls: once one ran, a refusal later keeps it."""
    user_id = uuid.UUID((await user_factory())["id"])
    reply = _reply(input_tokens=10_000, output_tokens=1_000)
    one_call = round(claude_cost_usd(reply.usage) * MICRO_USD_PER_USD)
    prepare_micro = AI_CALL_WEIGHTS[AiCallKind.PREPARE] * round(_UNIT_USD * MICRO_USD_PER_USD)
    await _spend(_CEILING_MICRO - prepare_micro - one_call // 2)
    create = AsyncMock(return_value=reply)
    with claude_call_tracker.track_request(), patch.object(claude_service, "create_with_backoff", create):
        charge = await ai_quota_service.reserve(user_id, AiCallKind.PREPARE)
        await _spend(prepare_micro)  # other users' calls land while this job runs
        await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="resume_critique", user_id=user_id,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge,
        )
        with pytest.raises(AiQuotaExceeded):
            await claude_service.call_claude(
                system_prompt="s", user_content="u", context_type="resume_rewrite", user_id=user_id,
                retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge,
            )
    assert create.await_count == 1
    assert await _used(db, ai_quota_service.user_bucket(user_id)) == AI_CALL_WEIGHTS[AiCallKind.PREPARE]
    assert await _used(db, GLOBAL_BUCKET) == prepare_micro
    assert not charge.refund_state.refunded


async def test_a_charge_refused_before_its_first_call_is_handed_back(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    create = AsyncMock(return_value=_reply(input_tokens=1, output_tokens=1))
    with claude_call_tracker.track_request(), patch.object(claude_service, "create_with_backoff", create):
        charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        await _spend(_CEILING_MICRO)
        with pytest.raises(AiQuotaExceeded):
            await _call_with(user_id, charge)
    create.assert_not_awaited()
    assert await _used(db, ai_quota_service.user_bucket(user_id)) == 0
    assert await _used(db, GLOBAL_BUCKET) == 0
    assert charge.refund_state.refunded


async def _call_with(user_id: uuid.UUID, budget: Any) -> Any:
    return await claude_service.call_claude(
        system_prompt="s", user_content="u", context_type="job_analysis", user_id=user_id,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=budget,
    )


async def test_a_discovery_pass_stops_when_a_call_is_refused_at_the_ceiling(monkeypatch: pytest.MonkeyPatch) -> None:
    user_id = uuid.uuid4()
    monkeypatch.setattr(ai_access_service, "ai_allowed_for_user_id", AsyncMock(return_value=True))
    monkeypatch.setattr(discovery_score_service, "_is_still_scorable", AsyncMock(return_value=True))
    jobs = [DiscoveredJob(
        user_id=user_id, source="jsearch", source_external_id=str(uuid.uuid4()), title="Engineer",
        company_name="Acme", remote_type="remote",
    ) for _ in range(4)]
    refused = AiQuotaExceeded(code=AI_GLOBAL_QUOTA_CODE, message="at capacity", retry_after_seconds=60)
    score = AsyncMock(side_effect=refused)
    session_cm = AsyncMock()
    session_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
    session_cm.__aexit__ = AsyncMock(return_value=None)
    with (
        patch.object(discovery_score_service, "AsyncSessionLocal", return_value=session_cm),
        patch.object(
            discovery_score_service.discovery_prefilter_service, "rank_unscored_for_user",
            new=AsyncMock(return_value=MagicMock(rows=jobs, branch="embedding", eligible_count=len(jobs))),
        ),
        patch.object(discovery_score_service, "score_discovered_job", new=score),
    ):
        await _REAL_SCORE(user_id, batch=10)
    assert score.await_count == 1


def test_a_job_stopped_at_the_ceiling_stores_the_capacity_copy() -> None:
    refused = AiQuotaExceeded(code=AI_GLOBAL_QUOTA_CODE, message="Try again in 3h", retry_after_seconds=10_800)
    assert user_failure_message(refused, fallback="other") == AI_CAPACITY_STORED_MESSAGE
