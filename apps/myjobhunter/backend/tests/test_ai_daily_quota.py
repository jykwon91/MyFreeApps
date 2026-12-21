"""Daily AI quota: per-user unit cap, global spend ceiling, UTC-day reset, atomicity."""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Callable
from datetime import date, datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.repositories.daily_quota_repo import get_daily_usage

from app.core.ai_quota_constants import (
    AI_GLOBAL_QUOTA_CODE,
    AI_USER_QUOTA_CODE,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    AiCallKind,
)
from app.core.config import settings
from app.services.ai_usage import ai_quota_service
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.retry_after import seconds_until_utc_midnight
from app.services.job_analysis.job_analysis_error import JobAnalysisError

_DAY_ONE = date(2030, 1, 1)
_DAY_TWO = date(2030, 1, 2)


@pytest.fixture(autouse=True)
def _pinned_day(monkeypatch: pytest.MonkeyPatch) -> list[date]:
    """Today is whatever ``clock[0]`` says; tests move it to cross midnight."""
    clock = [_DAY_ONE]
    monkeypatch.setattr(ai_quota_service, "utc_today", lambda: clock[0])
    return clock


@pytest.fixture
def small_caps(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", 3)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 1.0)
    monkeypatch.setattr(settings, "ai_estimated_cost_usd_per_unit", 0.1)  # 10 units globally


async def _user_used(db: AsyncSession, user_id: uuid.UUID, day: date) -> int:
    return await get_daily_usage(db, bucket=ai_quota_service.user_bucket(user_id), today=day)


@pytest.mark.usefixtures("small_caps")
async def test_under_quota_is_allowed_and_counted(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
    assert await _user_used(db, user_id, _DAY_ONE) == 2
    assert await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=_DAY_ONE) == 2 * 100_000


@pytest.mark.usefixtures("small_caps")
async def test_at_quota_last_call_is_allowed_then_over_quota_is_refused(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    assert refused.value.code == AI_USER_QUOTA_CODE
    assert refused.value.retry_after_seconds > 0
    assert await _user_used(db, user_id, _DAY_ONE) == 3, "a refused call must not be charged"


@pytest.mark.usefixtures("small_caps")
async def test_a_heavy_call_that_does_not_fit_is_refused_whole(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.reserve(user_id, AiCallKind.PREPARE)  # 10 units > 3 cap
    assert await _user_used(db, user_id, _DAY_ONE) == 1


@pytest.mark.usefixtures("small_caps")
async def test_one_users_cap_does_not_limit_another(db: AsyncSession) -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(first, AiCallKind.TURN)
    await ai_quota_service.reserve(second, AiCallKind.TURN)
    assert await _user_used(db, second, _DAY_ONE) == 1


@pytest.mark.usefixtures("small_caps")
async def test_quota_resets_on_the_next_utc_day(
    db: AsyncSession, _pinned_day: list[date],
) -> None:
    user_id = uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    _pinned_day[0] = _DAY_TWO
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    assert await _user_used(db, user_id, _DAY_TWO) == 1
    assert await _user_used(db, user_id, _DAY_ONE) == 3


@pytest.mark.usefixtures("small_caps")
async def test_global_ceiling_refuses_everyone_and_rolls_back_the_user_charge(
    db: AsyncSession,
) -> None:
    for _ in range(10):  # ten distinct users, one unit each: spends the $1 ceiling
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)

    latecomer = uuid.uuid4()
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(latecomer, AiCallKind.TURN)

    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    assert await _user_used(db, latecomer, _DAY_ONE) == 0, "user charge must roll back"
    assert await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=_DAY_ONE) == MICRO_USD_PER_USD


async def test_zero_global_ceiling_is_a_kill_switch(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
    assert refused.value.code == AI_GLOBAL_QUOTA_CODE


@pytest.mark.usefixtures("small_caps")
async def test_concurrent_calls_cannot_overshoot_the_user_cap(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    results = await asyncio.gather(
        *(ai_quota_service.reserve(user_id, AiCallKind.TURN) for _ in range(12)),
        return_exceptions=True,
    )
    refused = [r for r in results if isinstance(r, AiQuotaExceeded)]
    assert len(refused) == 9
    assert await _user_used(db, user_id, _DAY_ONE) == 3


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (datetime(2030, 1, 1, 23, 59, 0, tzinfo=timezone.utc), 60),
        (datetime(2030, 1, 1, 0, 0, 0, tzinfo=timezone.utc), 86_400),
        (datetime(2030, 12, 31, 12, 0, 0, tzinfo=timezone.utc), 43_200),
    ],
)
def test_seconds_until_utc_midnight(now: datetime, expected: int) -> None:
    assert seconds_until_utc_midnight(now) == expected


# ---------------------------------------------------------------------------
# Over HTTP: 429 body + Retry-After, and the Claude call never runs.
# ---------------------------------------------------------------------------

_ANALYZE_BODY = {"jd_text": "Senior engineer. " * 10}


async def test_analyze_over_quota_is_429_with_retry_after_and_no_claude_call(
    user_factory: Callable, as_user: Callable, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", 1)
    user = await user_factory()
    with patch(
        "app.services.job_analysis.job_analysis_service.analyze", new_callable=AsyncMock,
    ) as analyze:
        analyze.side_effect = JobAnalysisError("boom")  # a handled 502 ends the request
        async with await as_user(user) as authed:
            first = await authed.post("/jobs/analyze", json=_ANALYZE_BODY)
            assert first.status_code != 429
            assert analyze.await_count == 1

            second = await authed.post("/jobs/analyze", json=_ANALYZE_BODY)

    assert second.status_code == 429
    detail = second.json()["detail"]
    assert detail["code"] == AI_USER_QUOTA_CODE
    assert "resets in" in detail["reason"]
    assert int(second.headers["Retry-After"]) == detail["retry_after_seconds"] > 0
    assert analyze.await_count == 1, "Claude ran on a refused call"


async def test_refinement_start_over_global_ceiling_is_429(
    user_factory: Callable, as_user: Callable, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    user = await user_factory()
    with patch(
        "app.services.resume_refinement.session_service.start_session", new_callable=AsyncMock,
    ) as start:
        async with await as_user(user) as authed:
            response = await authed.post(
                "/resume-refinement/sessions", json={"source_resume_job_id": str(uuid.uuid4())},
            )
    assert response.status_code == 429
    assert response.json()["detail"]["code"] == AI_GLOBAL_QUOTA_CODE
    assert start.await_count == 0


@pytest.mark.usefixtures("small_caps")
async def test_account_deletion_removes_only_that_users_counter(
    db: AsyncSession, user_factory: Callable,
) -> None:
    from app.models.user.user import User
    from app.services.user import account_deletion_service

    registered = await user_factory()
    user = await db.get(User, uuid.UUID(str(registered["id"])))
    other = uuid.uuid4()
    await ai_quota_service.reserve(user.id, AiCallKind.TURN)
    await ai_quota_service.reserve(other, AiCallKind.TURN)

    await account_deletion_service.prepare_deletion(db, user)

    assert await _user_used(db, user.id, _DAY_ONE) == 0
    assert await _user_used(db, other, _DAY_ONE) == 1
