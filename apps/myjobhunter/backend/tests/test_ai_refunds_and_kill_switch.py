"""A charge is never refunded after Claude ran; one switch stops background Claude work too; discovery is metered."""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from contextlib import ExitStack
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import httpx
import pytest
from httpx import AsyncClient
from platform_shared.extraction import ExtractionError
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, utc_today
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_features import ai_spend_allowed
from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    DISCOVERY_SCORE_COST_MICRO_USD,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    AiCallKind,
)
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.user.user import User
from app.services.ai_usage import ai_access_service, ai_quota_service, claude_call_tracker
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.discovery import discovery_score_service
from app.services.extraction import claude_service
from app.services.resume_refinement.errors import PreparationFailed
from app.workers import resume_parser_worker
from tests.test_ai_daily_quota import _REFUNDS, ROUTES, _post

UserFactory = Callable[[], Awaitable[dict[str, Any]]]
AsUser = Callable[[dict[str, Any]], Awaitable[AsyncClient]]


@pytest.fixture(autouse=True)
async def _real_today_with_empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    """Today's real counters, emptied first: these tests read exact totals (they commit through their own sessions)."""
    monkeypatch.setattr(ai_quota_service, "utc_today", utc_today)
    await db.execute(delete(DailyUsageCounter).where(DailyUsageCounter.day == utc_today()))
    await db.commit()


async def _global_used(db: AsyncSession) -> int:
    return await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=utc_today())


async def _used(db: AsyncSession, user_id: uuid.UUID) -> int:
    return await get_daily_usage(db, bucket=ai_quota_service.user_bucket(user_id), today=utc_today())


# --- refunds only happen before Claude ----------------------------------------------------------


@pytest.mark.parametrize("case", [pytest.param(c, id=c.id) for c in _REFUNDS])
async def test_a_refusal_after_claude_ran_keeps_the_charge(
    case: Any, user_factory: UserFactory, as_user: AsUser, db: AsyncSession,
) -> None:
    """Every refund path, with Claude having run first: the same refusal no longer hands the charge back."""
    route = next(r for r in ROUTES if r.id == case.route_id)

    async def claude_ran_then_refused(*_a: object, **_k: object) -> Any:
        claude_call_tracker.note_claude_call()
        if case.error is not None:
            raise case.error
        return case.result

    user = await user_factory()
    with ExitStack() as stack:
        for target, value in route.before:
            stack.enter_context(patch(target, new=AsyncMock(return_value=value)))
        stack.enter_context(patch(route.paid_call, new=AsyncMock(side_effect=claude_ran_then_refused)))
        async with await as_user(user) as authed:
            await _post(authed, route)
    # Nothing is refunded once Claude ran, so the charge stands whatever the status.
    user_id = uuid.UUID(user["id"])
    assert await _used(db, user_id) == AI_CALL_WEIGHTS[route.kind]
    assert await _global_used(db) > 0


async def test_deleting_the_person_while_a_draft_runs_does_not_refund_it(
    user_factory: UserFactory, as_user: AsUser, db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Loop: create person, draft, delete while Claude runs. Each draft after Claude stays charged."""
    monkeypatch.setattr(settings, "ai_user_daily_units", 3 * AI_CALL_WEIGHTS[AiCallKind.OUTREACH_DRAFT])
    route = next(r for r in ROUTES if r.id == "outreach-draft")

    async def person_deleted_during_claude(*_a: object, **_k: object) -> None:
        claude_call_tracker.note_claude_call()
        return None  # draft_message's answer when the person is gone when Claude returns

    user = await user_factory()
    statuses: list[int] = []
    with patch(route.paid_call, new=AsyncMock(side_effect=person_deleted_during_claude)):
        async with await as_user(user) as authed:
            for _ in range(4):
                statuses.append((await _post(authed, route)).status_code)
    assert statuses == [404, 404, 404, 429]
    assert await _used(db, uuid.UUID(user["id"])) == 3 * AI_CALL_WEIGHTS[AiCallKind.OUTREACH_DRAFT]


async def test_a_second_charge_in_the_same_request_is_refundable_only_until_claude_runs() -> None:
    first = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
    claude_call_tracker.note_claude_call()
    second = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
    assert claude_call_tracker.calls_since(first.claude_calls_at_reserve) == 1
    assert claude_call_tracker.calls_since(second.claude_calls_at_reserve) == 0


async def test_claude_service_notes_every_call_it_sends(monkeypatch: pytest.MonkeyPatch) -> None:
    start = claude_call_tracker.start_tracking()
    request = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    monkeypatch.setattr(
        claude_service, "create_with_backoff", AsyncMock(side_effect=anthropic.APIConnectionError(request=request)),
    )
    monkeypatch.setattr(claude_service, "_record_log", AsyncMock())
    with pytest.raises(ExtractionError):
        await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="outreach_draft", user_id=uuid.uuid4(),
            retry_policy=REQUEST_PATH_CLAUDE_RETRY,
        )
    assert claude_call_tracker.calls_since(start) == 1


async def test_a_refund_before_claude_still_goes_through(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
    await ai_quota_service.refund(charge)
    assert await _used(db, user_id) == 0
    assert await _global_used(db) == 0


# --- one switch for every Claude path --------------------------------------------------------------


@pytest.mark.parametrize(
    ("mode", "ceiling", "allowed"),
    [("off", 25.0, False), ("superusers", 0.0, False), ("everyone", 0.0, False), ("superusers", 25.0, True)],
)
def test_the_spend_predicate(mode: str, ceiling: float, allowed: bool, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", ceiling)
    assert ai_spend_allowed(settings) is allowed


async def _superuser(db: AsyncSession, user_factory: UserFactory, **flags: bool) -> uuid.UUID:
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    await db.execute(update(User).where(User.id == user_id).values(is_superuser=True, **flags))
    await db.commit()
    return user_id


async def test_background_access_stops_with_the_kill_switch(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user_id = await _superuser(db, user_factory)
    assert await ai_access_service.ai_enabled_for_user_id(user_id) is True
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    assert await ai_access_service.ai_enabled_for_user_id(user_id) is False


@pytest.mark.parametrize("flags", [{"is_active": False}, {"is_verified": False}])
async def test_background_access_needs_an_active_verified_account(
    flags: dict[str, bool], db: AsyncSession, user_factory: UserFactory,
) -> None:
    user_id = await _superuser(db, user_factory, **flags)
    assert await ai_access_service.ai_enabled_for_user_id(user_id) is False


async def test_a_resume_parse_attempt_makes_no_claude_call_with_the_kill_switch_on(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Every attempt, first or retry, goes through _run_extraction: the switch stops it before Claude."""
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    monkeypatch.setattr(settings, "ai_features_mode", "everyone")
    extract = AsyncMock()
    with (
        patch.object(resume_parser_worker, "get_storage"),
        patch.object(resume_parser_worker.async_storage, "download_file", new=AsyncMock(return_value=b"x")),
        patch.object(resume_parser_worker, "extract_text", new=AsyncMock(return_value=("text", 4))),
        patch.object(resume_parser_worker, "extract_resume", new=extract),
        pytest.raises(AiFeaturesNotEnabled),
    ):
        await resume_parser_worker._run_extraction(
            job_id=uuid.uuid4(), user_id=uuid.uuid4(), profile_id=uuid.uuid4(),
            file_path="f", content_type="application/pdf", claimed_at=None,  # type: ignore[arg-type]
        )
    extract.assert_not_awaited()


async def test_refinement_preparation_makes_no_claude_call_with_the_kill_switch_on(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services.resume_refinement import session_lifecycle_service

    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    critique = AsyncMock()
    with patch.object(session_lifecycle_service.critique_service, "run_critique", new=critique), pytest.raises(
        PreparationFailed,
    ):
        await session_lifecycle_service.prepare_session(
            db=AsyncMock(), session=MagicMock(), user_id=uuid.uuid4(),
        )
    critique.assert_not_awaited()


async def test_scheduled_discovery_scoring_does_nothing_with_the_kill_switch_on(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user_id = await _superuser(db, user_factory)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    prefilter = AsyncMock()
    score = AsyncMock()
    with (
        patch.object(discovery_score_service.discovery_prefilter_service, "rank_unscored_for_user", new=prefilter),
        patch.object(discovery_score_service, "score_discovered_job", new=score),
    ):
        await _REAL_SCORE(user_id)
    prefilter.assert_not_awaited()
    score.assert_not_awaited()


_REAL_SCORE = discovery_score_service.score_user_inbox


# --- discovery scoring is metered, atomically ------------------------------------------------------


async def test_a_users_discovery_reservations_stop_at_their_daily_budget(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    cap = 3 * DISCOVERY_SCORE_COST_MICRO_USD
    results = [await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=cap) for _ in range(4)]
    assert results == [True, True, True, False]
    assert await _global_used(db) == cap


async def test_discovery_spend_counts_against_the_global_ceiling_and_rolls_the_user_bucket_back(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 2 * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD)
    user_id = uuid.uuid4()
    big = 100 * DISCOVERY_SCORE_COST_MICRO_USD
    results = [await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=big) for _ in range(3)]
    assert results == [True, True, False]
    bucket = ai_quota_service.discovery_bucket(user_id)
    assert await get_daily_usage(db, bucket=bucket, today=utc_today()) == 2 * DISCOVERY_SCORE_COST_MICRO_USD


async def test_interactive_spend_and_discovery_share_the_ceiling(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    turn_micro = AI_CALL_WEIGHTS[AiCallKind.TURN] * round(settings.ai_estimated_cost_usd_per_unit * MICRO_USD_PER_USD)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", turn_micro / MICRO_USD_PER_USD)
    await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
    assert await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6) is False


async def test_a_refused_ceiling_of_zero_reserves_nothing(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    assert await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6) is False
    assert await _global_used(db) == 0


async def test_two_concurrent_passes_cannot_overshoot_the_users_discovery_budget(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user_id = uuid.uuid4()
    budget_postings = 4
    monkeypatch.setattr(settings, "discovery_daily_budget_usd", budget_postings * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD)
    monkeypatch.setattr(ai_access_service, "ai_enabled_for_user_id", AsyncMock(return_value=True))
    jobs = [DiscoveredJob(
        user_id=user_id, source="jsearch", source_external_id=str(uuid.uuid4()), title="Engineer",
        company_name="Acme", remote_type="remote",
    ) for _ in range(6)]
    prefilter = MagicMock(rows=jobs, branch="embedding", eligible_count=len(jobs))
    scored: list[uuid.UUID] = []

    async def _score(_user_id: uuid.UUID, job_id: uuid.UUID, **_kw: object) -> MagicMock:
        await asyncio.sleep(0)  # let the other pass reach its own reservation
        scored.append(job_id)
        return MagicMock()

    session_cm = AsyncMock()
    session_cm.__aenter__ = AsyncMock(return_value=AsyncMock())
    session_cm.__aexit__ = AsyncMock(return_value=None)
    with (
        patch.object(discovery_score_service, "AsyncSessionLocal", return_value=session_cm),
        patch.object(
            discovery_score_service.discovery_prefilter_service, "rank_unscored_for_user",
            new=AsyncMock(return_value=prefilter),
        ),
        patch.object(discovery_score_service, "score_discovered_job", new=AsyncMock(side_effect=_score)),
    ):
        await asyncio.gather(_REAL_SCORE(user_id, batch=10), _REAL_SCORE(user_id, batch=10))
    assert len(scored) == budget_postings
    assert await _global_used(db) == budget_postings * DISCOVERY_SCORE_COST_MICRO_USD
