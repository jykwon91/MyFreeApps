"""A charge is refunded at most once, a refunded charge pays for no Claude call, and only the
per-posting reservation makes a discovery scoring allowance.

Real Postgres counters through ``ai_quota_service``; the Claude SDK is never reached.
"""
from __future__ import annotations

import asyncio
import uuid

import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, utc_today
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import AI_CALL_WEIGHTS, GLOBAL_BUCKET, AiCallKind, BackgroundAiJob
from app.services.ai_usage import ai_access_service, ai_quota_service, claude_call_tracker
from app.services.ai_usage.ai_budget_check import check_budget
from app.services.ai_usage.ai_budget_refused import AiBudgetRefused
from tests.ai_budget_fixtures import allowance_for


@pytest.fixture(autouse=True)
async def _real_today_with_empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(ai_quota_service, "utc_today", utc_today)
    await db.execute(delete(DailyUsageCounter).where(DailyUsageCounter.day == utc_today()))
    await db.commit()


async def _used(db: AsyncSession, bucket: str) -> int:
    return await get_daily_usage(db, bucket=bucket, today=utc_today())


async def test_a_second_refund_of_the_same_charge_gives_nothing_back(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    with claude_call_tracker.track_request():
        first = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        kept = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        await ai_quota_service.refund(first)
        await ai_quota_service.refund(first)
    assert await _used(db, ai_quota_service.user_bucket(user_id)) == AI_CALL_WEIGHTS[AiCallKind.ANALYZE]
    assert await _used(db, GLOBAL_BUCKET) == kept.global_amount


async def test_concurrent_refunds_of_one_charge_give_it_back_once(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        kept = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        await asyncio.gather(*(ai_quota_service.refund(charge) for _ in range(4)))
    assert await _used(db, GLOBAL_BUCKET) == kept.global_amount


async def test_a_refunded_charge_pays_for_no_claude_call() -> None:
    user_id = uuid.uuid4()
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
        check_budget(charge, user_id=user_id, context_type="job_analysis")
        await ai_quota_service.refund(charge)
    with pytest.raises(AiBudgetRefused, match="refunded"):
        check_budget(charge, user_id=user_id, context_type="job_analysis")


async def test_a_charge_whose_refund_was_refused_still_pays() -> None:
    user_id = uuid.uuid4()
    charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)  # no tracker: never refunded
    await ai_quota_service.refund(charge)
    check_budget(charge, user_id=user_id, context_type="job_analysis")


async def test_no_discovery_scoring_allowance_comes_from_the_access_check() -> None:
    with pytest.raises(ValueError, match="reserve_discovery_posting"):
        await ai_access_service.background_allowance(uuid.uuid4(), BackgroundAiJob.DISCOVERY_SCORE)


async def test_the_access_check_is_false_for_an_unknown_user() -> None:
    assert await ai_access_service.ai_allowed_for_user_id(uuid.uuid4()) is False, "no such user"


async def test_the_per_posting_reservation_makes_the_discovery_allowance() -> None:
    user_id = uuid.uuid4()
    allowance = await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=10**6)
    assert allowance == allowance_for(user_id, BackgroundAiJob.DISCOVERY_SCORE)
    check_budget(allowance, user_id=user_id, context_type="discovery_score")
