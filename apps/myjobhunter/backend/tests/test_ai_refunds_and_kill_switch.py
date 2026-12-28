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
    AI_KIND_CONTEXT_TYPES,
    AI_MAX_CALL_WEIGHT,
    AI_RECONCILED_CONTEXT_TYPES,
    KNOWN_CONTEXT_TYPES,
    DISCOVERY_SCORE_COST_MICRO_USD,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    AiCallKind,
    BackgroundAiJob,
)
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.user.user import User
from app.core.claude_call_tracking_middleware import ClaudeCallTrackingMiddleware
from app.services.ai_usage import ai_access_service, ai_quota_service, claude_call_tracker
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.ai_usage.background_allowance import BackgroundAllowance
from app.services.discovery import discovery_score_service
from app.services.job_analysis.job_analysis_url_read_error import JobAnalysisUrlReadError
from app.services.extraction import claude_service
from app.services.resume_refinement.errors import PreparationFailed
from app.workers import resume_parser_worker
from tests.ai_budget_fixtures import allowance_for, charge_for
from tests.ai_route_cases import ROUTE_BY_ID, REFUND_CASES, RefundCase, post_to_route, stub_route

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


# --- refunds only happen before the charge's own Claude call ------------------------------------


@pytest.mark.parametrize("case", [pytest.param(c, id=c.id) for c in REFUND_CASES])
async def test_a_request_refused_before_claude_hands_the_charge_back(
    case: RefundCase, user_factory: UserFactory, as_user: AsUser, db: AsyncSession,
) -> None:
    route = ROUTE_BY_ID[case.route_id]
    user = await user_factory()
    with ExitStack() as stack:
        stub_route(route, stack, error=case.error, result=case.result, claude_ran=False, before=case.before)
        async with await as_user(user) as authed:
            await post_to_route(authed, route)
    assert await _used(db, uuid.UUID(user["id"])) == 0
    assert await _global_used(db) == 0


@pytest.mark.parametrize("case", [pytest.param(c, id=c.id) for c in REFUND_CASES if not c.before_claude_only])
async def test_a_refusal_after_claude_ran_keeps_the_charge(
    case: RefundCase, user_factory: UserFactory, as_user: AsUser, db: AsyncSession,
) -> None:
    """Every refund path, with the charge's Claude call made first: the same refusal no longer refunds."""
    route = ROUTE_BY_ID[case.route_id]
    user = await user_factory()
    with ExitStack() as stack:
        stub_route(route, stack, error=case.error, result=case.result, claude_ran=True, before=case.before)
        async with await as_user(user) as authed:
            await post_to_route(authed, route)
    assert await _used(db, uuid.UUID(user["id"])) == AI_CALL_WEIGHTS[route.kind]
    assert await _global_used(db) > 0


async def test_deleting_the_person_while_a_draft_runs_does_not_refund_it(
    user_factory: UserFactory, as_user: AsUser, db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Loop: create person, draft, delete while Claude runs. Each draft after Claude stays charged."""
    monkeypatch.setattr(settings, "ai_user_daily_units", 3 * AI_CALL_WEIGHTS[AiCallKind.OUTREACH_DRAFT])
    route = ROUTE_BY_ID["outreach-draft"]
    user = await user_factory()
    statuses: list[int] = []
    with ExitStack() as stack:
        stub_route(route, stack, result=None)  # the person is gone when Claude returns
        async with await as_user(user) as authed:
            for _ in range(4):
                statuses.append((await post_to_route(authed, route)).status_code)
    assert statuses == [404, 404, 404, 429]
    assert await _used(db, uuid.UUID(user["id"])) == 3 * AI_CALL_WEIGHTS[AiCallKind.OUTREACH_DRAFT]


async def test_the_url_fallbacks_own_claude_call_does_not_spend_the_analysis_charge(
    user_factory: UserFactory, as_user: AsUser, db: AsyncSession,
) -> None:
    """The fallback (its own charge) ran, then the URL could not be read: the analysis charge goes back."""
    route = ROUTE_BY_ID["analyze"]
    user = await user_factory()

    async def fallback_ran_then_unreadable(*_a: object, **_k: object) -> None:
        claude_call_tracker.note_claude_call("jd_url_parse")
        raise JobAnalysisUrlReadError("unreadable")

    with patch(route.paid_call, new=AsyncMock(side_effect=fallback_ran_then_unreadable)):
        async with await as_user(user) as authed:
            await post_to_route(authed, route)
    assert await _used(db, uuid.UUID(user["id"])) == 0


async def test_an_unrelated_claude_call_does_not_spend_a_charge_but_its_own_does(db: AsyncSession) -> None:
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
        claude_call_tracker.note_claude_call("jd_url_parse")
        await ai_quota_service.refund(charge)
        assert await _global_used(db) == 0
        again = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
        claude_call_tracker.note_claude_call("job_analysis")
        await ai_quota_service.refund(again)
        assert await _global_used(db) == again.global_amount


async def test_counting_starts_at_the_charge_not_at_the_start_of_the_request(db: AsyncSession) -> None:
    """An earlier charge's Claude call must not spend a later charge of the same kind in the same request."""
    with claude_call_tracker.track_request():
        first = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
        claude_call_tracker.note_claude_call("job_analysis")
        second = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
        assert second.claude_calls_at_reserve == 1
        await ai_quota_service.refund(second)
    assert await _global_used(db) == first.global_amount


async def test_an_unlisted_claude_call_type_spends_every_charge(db: AsyncSession) -> None:
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
        claude_call_tracker.note_claude_call("some_new_context")
        await ai_quota_service.refund(charge)
    assert await _global_used(db) == charge.global_amount


async def test_a_charge_taken_outside_a_request_is_never_refunded(db: AsyncSession) -> None:
    charge = await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE)
    assert charge.tracker is None
    await ai_quota_service.refund(charge)
    assert await _global_used(db) == charge.global_amount


async def test_a_charge_taken_in_a_child_task_is_refused_a_refund_once_claude_ran_in_the_parent(
    db: AsyncSession,
) -> None:
    """The tracker is one object shared by every task of the request, so the outcome never depends on the task."""
    with claude_call_tracker.track_request():
        charge = await asyncio.create_task(ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE))
        assert charge.tracker is claude_call_tracker.current()
        claude_call_tracker.note_claude_call("job_analysis")
        await ai_quota_service.refund(charge)
    assert await _global_used(db) == charge.global_amount


async def test_a_charge_taken_in_a_child_task_is_refunded_when_claude_did_not_run(db: AsyncSession) -> None:
    with claude_call_tracker.track_request():
        charge = await asyncio.create_task(ai_quota_service.reserve(uuid.uuid4(), AiCallKind.ANALYZE))
        await ai_quota_service.refund(charge)
    assert await _global_used(db) == 0


async def test_the_middleware_gives_every_http_request_its_own_tracker() -> None:
    seen: list[object] = []

    async def inner(scope: Any, receive: Any, send: Any) -> None:
        seen.append(claude_call_tracker.current())

    middleware = ClaudeCallTrackingMiddleware(inner)
    for _ in range(2):
        await middleware({"type": "http"}, AsyncMock(), AsyncMock())
    assert all(isinstance(t, claude_call_tracker.ClaudeCallTracker) for t in seen)
    assert seen[0] is not seen[1]
    assert claude_call_tracker.current() is None


async def test_claude_service_notes_every_call_it_sends(monkeypatch: pytest.MonkeyPatch) -> None:
    request = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    monkeypatch.setattr(
        claude_service, "create_with_backoff", AsyncMock(side_effect=anthropic.APIConnectionError(request=request)),
    )
    monkeypatch.setattr(claude_service, "_record_log", AsyncMock())
    user_id = uuid.uuid4()
    with claude_call_tracker.track_request() as tracker, pytest.raises(ExtractionError):
        await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="outreach_draft", user_id=user_id,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge_for(user_id, AiCallKind.OUTREACH_DRAFT),
        )
    assert tracker.context_types == ["outreach_draft"]


def test_every_charge_kind_names_the_context_types_it_pays_for() -> None:
    assert set(AI_KIND_CONTEXT_TYPES) == set(AiCallKind)
    assert KNOWN_CONTEXT_TYPES <= set(AI_RECONCILED_CONTEXT_TYPES)


async def test_an_over_quota_user_asking_for_a_missing_company_gets_a_404_and_touches_no_quota(
    user_factory: UserFactory, as_user: AsUser, db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    await ai_quota_service.reserve(user_id, AiCallKind.PREPARE)  # the user's whole day
    used = await _used(db, user_id)
    reserve = AsyncMock(wraps=ai_quota_service.reserve)
    with patch.object(ai_quota_service, "reserve", new=reserve):
        async with await as_user(user) as authed:
            responses = [await authed.post(f"/companies/{uuid.uuid4()}/research") for _ in range(3)]
    assert [r.status_code for r in responses] == [404, 404, 404]
    assert reserve.await_count == 0
    assert await _used(db, user_id) == used


async def test_a_refused_charge_for_an_existing_company_is_429(
    user_factory: UserFactory, as_user: AsUser, db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
    user = await user_factory()
    await ai_quota_service.reserve(uuid.UUID(user["id"]), AiCallKind.PREPARE)
    async with await as_user(user) as authed:
        company = await authed.post("/companies", json={"name": "Acme", "primary_domain": "acme.example.com"})
        response = await authed.post(f"/companies/{company.json()['id']}/research")
    assert response.status_code == 429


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
    assert await ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE) == BackgroundAllowance(user_id=user_id, job=BackgroundAiJob.RESUME_PARSE)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    assert await ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE) is None


@pytest.mark.parametrize("flags", [{"is_active": False}, {"is_verified": False}])
async def test_background_access_needs_an_active_verified_account(
    flags: dict[str, bool], db: AsyncSession, user_factory: UserFactory,
) -> None:
    user_id = await _superuser(db, user_factory, **flags)
    assert await ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE) is None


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


def _discovery_allowance(user_id: uuid.UUID) -> BackgroundAllowance:
    return BackgroundAllowance(user_id=user_id, job=BackgroundAiJob.DISCOVERY_SCORE)


async def test_a_users_discovery_reservations_stop_at_their_daily_budget(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    cap = 3 * DISCOVERY_SCORE_COST_MICRO_USD
    results = [await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=cap) for _ in range(4)]
    assert results == [_discovery_allowance(user_id)] * 3 + [None]
    assert await _global_used(db) == cap


async def test_discovery_spend_counts_against_the_global_ceiling_and_rolls_the_user_bucket_back(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 2 * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD)
    user_id = uuid.uuid4()
    big = 100 * DISCOVERY_SCORE_COST_MICRO_USD
    results = [await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=big) for _ in range(3)]
    assert results == [_discovery_allowance(user_id)] * 2 + [None]
    bucket = ai_quota_service.discovery_bucket(user_id)
    assert await get_daily_usage(db, bucket=bucket, today=utc_today()) == 2 * DISCOVERY_SCORE_COST_MICRO_USD


async def test_interactive_spend_and_discovery_share_the_ceiling(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    turn_micro = AI_CALL_WEIGHTS[AiCallKind.TURN] * round(settings.ai_estimated_cost_usd_per_unit * MICRO_USD_PER_USD)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", turn_micro / MICRO_USD_PER_USD)
    await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)
    assert await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6) is None


async def test_a_discovery_reservation_logs_yesterdays_reconciliation_once_a_day(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reconcile = AsyncMock()
    monkeypatch.setattr(ai_quota_service.ai_spend_reconciliation, "log_previous_day_once", reconcile)
    await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6)
    reconcile.assert_awaited_once_with(utc_today())


async def test_a_refused_ceiling_of_zero_reserves_nothing(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    assert await ai_quota_service.reserve_discovery_posting(uuid.uuid4(), user_cap_micro_usd=10**6) is None
    assert await _global_used(db) == 0


async def test_two_concurrent_passes_cannot_overshoot_the_users_discovery_budget(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user_id = uuid.uuid4()
    budget_postings = 4
    monkeypatch.setattr(settings, "discovery_daily_budget_usd", budget_postings * DISCOVERY_SCORE_COST_MICRO_USD / MICRO_USD_PER_USD)
    monkeypatch.setattr(ai_access_service, "background_allowance", AsyncMock(side_effect=allowance_for))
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
