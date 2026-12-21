"""Daily AI quota: per-user unit cap, global spend ceiling, UTC-day reset, atomicity, refunds."""
from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Awaitable, Callable
from contextlib import ExitStack
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount

from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_DISABLED_CODE,
    AI_GLOBAL_QUOTA_CODE,
    AI_MAX_CALL_WEIGHT,
    AI_RECONCILED_CONTEXT_TYPES,
    AI_USER_QUOTA_CODE,
    GLOBAL_BUCKET,
    AiCallKind,
)
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import Settings, settings
from app.db.session import unit_of_work
from app.models.user.user import User
from app.services.ai_usage import ai_quota_service, ai_spend_reconciliation
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.ai_usage.retry_after import format_duration, seconds_until_utc_midnight
from app.services.application.jd_parsing_service import JdParseError
from app.services.extraction.jd_ai_extraction_error import JDAiExtractionError
from app.services.extraction.jd_url_fetcher import JDFetchError
from app.services.extraction.jd_url_parser import ExtractedJD
from app.services.job_analysis.job_analysis_error import JobAnalysisError
from app.services.job_analysis.job_analysis_invalid_url_error import JobAnalysisInvalidUrlError
from app.services.jobs.resume_validator import ResumeRejected
from app.services.people.outreach_draft_error import OutreachDraftError
from app.services.resume_refinement import session_helpers
from app.services.resume_refinement.errors import SourceJobNotFound
from app.services.user import account_deletion_service
from tests.test_resume_refinement_advance_cache import (
    _fresh_rewrite,
    _patch_rewrite,
    _make_session,
    _setup,
    _two_targets,
)

_DAY_ONE = date(2030, 1, 1)
_DAY_TWO = date(2030, 1, 2)
_TURN = AI_CALL_WEIGHTS[AiCallKind.TURN]
_UNIT_MICRO_USD = 50_000  # $0.05, the default cost of one unit

UserFactory = Callable[[], Awaitable[dict[str, Any]]]
AsUser = Callable[[dict[str, Any]], Awaitable[AsyncClient]]


@pytest.fixture(autouse=True)
def _pinned_day(monkeypatch: pytest.MonkeyPatch) -> list[date]:
    """Today is whatever ``clock[0]`` says; tests move it to cross midnight."""
    clock = [_DAY_ONE]
    monkeypatch.setattr(ai_quota_service, "utc_today", lambda: clock[0])
    return clock


@pytest.fixture
def small_caps(monkeypatch: pytest.MonkeyPatch) -> None:
    """Three turns per user; ten turns' worth of global spend ($1)."""
    monkeypatch.setattr(settings, "ai_user_daily_units", 3 * _TURN)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 10 * _TURN * 0.05)
    monkeypatch.setattr(settings, "ai_estimated_cost_usd_per_unit", 0.05)


async def _user_used(db: AsyncSession, user_id: uuid.UUID, day: date = _DAY_ONE) -> int:
    return await get_daily_usage(db, bucket=ai_quota_service.user_bucket(user_id), today=day)


async def _consume_units(user_id: uuid.UUID, units: int) -> None:
    async with unit_of_work() as db:
        assert await try_consume_daily_quota_amount(
            db, bucket=ai_quota_service.user_bucket(user_id), cap=1_000_000, amount=units, day=_DAY_ONE,
        )


async def _global_used(db: AsyncSession, day: date = _DAY_ONE) -> int:
    return await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=day)


# ---------------------------------------------------------------------------
# Kinds, weights, settings
# ---------------------------------------------------------------------------


def test_every_kind_is_a_distinct_member_with_a_weight() -> None:
    kinds = list(AiCallKind)
    assert len({kind.name for kind in kinds}) == len({kind.value for kind in kinds}) == len(kinds)
    assert AiCallKind.TURN is not AiCallKind.ANALYZE
    assert set(AI_CALL_WEIGHTS) == set(kinds)
    assert all(weight > 0 for weight in AI_CALL_WEIGHTS.values())
    assert AI_MAX_CALL_WEIGHT == max(AI_CALL_WEIGHTS.values())


def test_a_prepare_outweighs_a_turn_by_the_documented_factor() -> None:
    assert AI_CALL_WEIGHTS[AiCallKind.PREPARE] >= 20 * AI_CALL_WEIGHTS[AiCallKind.TURN] // 2


@pytest.mark.parametrize(
    "bad",
    [
        {"ai_user_daily_units": AI_MAX_CALL_WEIGHT - 1},
        {"ai_user_daily_units": 1_000_001},
        {"ai_estimated_cost_usd_per_unit": 0},
        {"ai_global_daily_spend_usd": -1},
        {"ai_global_daily_spend_usd": 2001},
        # Below the estimated cost of the largest call, so that action could never run.
        {"ai_global_daily_spend_usd": AI_MAX_CALL_WEIGHT * 0.05 - 0.01, "ai_estimated_cost_usd_per_unit": 0.05},
    ],
)
def test_out_of_range_quota_settings_stop_the_boot(bad: dict[str, float]) -> None:
    with pytest.raises(ValidationError):
        Settings(**{**settings.model_dump(), **bad})


def test_the_ceiling_plus_one_largest_call_must_fit_the_counter_column() -> None:
    # unit cost $10: the largest call is 40 x 10 = $400, so the ceiling can be at most 2147.483647 - 400.
    unit = {"ai_estimated_cost_usd_per_unit": 10.0}
    fits = Settings(**{**settings.model_dump(), **unit, "ai_global_daily_spend_usd": 1747.0})
    assert fits.ai_global_daily_spend_usd == 1747.0
    with pytest.raises(ValidationError, match="daily counter column"):
        Settings(**{**settings.model_dump(), **unit, "ai_global_daily_spend_usd": 1748.0})


def test_a_global_ceiling_of_zero_is_a_valid_kill_switch() -> None:
    assert Settings(**{**settings.model_dump(), "ai_global_daily_spend_usd": 0}).ai_global_daily_spend_usd == 0


def test_the_default_per_user_cap_is_a_fraction_of_the_default_global_ceiling() -> None:
    defaults = Settings.model_fields
    per_user_usd = defaults["ai_user_daily_units"].default * defaults["ai_estimated_cost_usd_per_unit"].default
    assert per_user_usd * 2 < defaults["ai_global_daily_spend_usd"].default


# ---------------------------------------------------------------------------
# reserve / refund
# ---------------------------------------------------------------------------


@pytest.mark.usefixtures("small_caps")
async def test_under_quota_is_allowed_and_counted_in_weight_units(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
    expected = _TURN + AI_CALL_WEIGHTS[AiCallKind.ANALYZE]
    assert await _user_used(db, user_id) == expected
    assert await _global_used(db) == expected * _UNIT_MICRO_USD


@pytest.mark.usefixtures("small_caps")
async def test_at_quota_last_call_is_allowed_then_over_quota_is_refused(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    assert refused.value.code == AI_USER_QUOTA_CODE
    assert refused.value.retry_after_seconds and refused.value.retry_after_seconds > 0
    assert await _user_used(db, user_id) == 3 * _TURN, "a refused call must not be charged"


@pytest.mark.usefixtures("small_caps")
async def test_a_heavy_call_that_does_not_fit_is_refused_whole(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.reserve(user_id, AiCallKind.PREPARE)
    assert await _user_used(db, user_id) == _TURN


@pytest.mark.usefixtures("small_caps")
async def test_one_users_cap_does_not_limit_another(db: AsyncSession) -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(first, AiCallKind.TURN)
    await ai_quota_service.reserve(second, AiCallKind.TURN)
    assert await _user_used(db, second) == _TURN


@pytest.mark.usefixtures("small_caps")
async def test_quota_resets_on_the_next_utc_day(db: AsyncSession, _pinned_day: list[date]) -> None:
    user_id = uuid.uuid4()
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    with pytest.raises(AiQuotaExceeded):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    _pinned_day[0] = _DAY_TWO
    await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    assert await _user_used(db, user_id, _DAY_TWO) == _TURN
    assert await _user_used(db, user_id, _DAY_ONE) == 3 * _TURN


@pytest.mark.usefixtures("small_caps")
async def test_global_ceiling_refuses_everyone_and_rolls_back_the_user_charge(db: AsyncSession) -> None:
    for _ in range(10):  # ten distinct users, one turn each: spends the ceiling
        await ai_quota_service.reserve(uuid.uuid4(), AiCallKind.TURN)

    latecomer = uuid.uuid4()
    with pytest.raises(AiQuotaExceeded) as refused:
        await ai_quota_service.reserve(latecomer, AiCallKind.TURN)

    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    assert await _user_used(db, latecomer) == 0, "user charge must roll back"
    assert await _global_used(db) == 10 * _TURN * _UNIT_MICRO_USD


@pytest.mark.usefixtures("small_caps")
async def test_refund_gives_back_both_charges_on_the_day_they_were_made(
    db: AsyncSession, _pinned_day: list[date],
) -> None:
    user_id = uuid.uuid4()
    charge = await ai_quota_service.reserve(user_id, AiCallKind.ANALYZE)
    _pinned_day[0] = _DAY_TWO  # midnight passes before the refund

    await ai_quota_service.refund(charge)

    assert await _user_used(db, user_id, _DAY_ONE) == 0
    assert await _global_used(db, _DAY_ONE) == 0
    assert await _global_used(db, _DAY_TWO) == 0


@pytest.mark.usefixtures("small_caps")
async def test_concurrent_calls_cannot_overshoot_the_user_cap(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    results = await asyncio.gather(
        *(ai_quota_service.reserve(user_id, AiCallKind.TURN) for _ in range(12)),
        return_exceptions=True,
    )
    assert sum(isinstance(r, AiQuotaExceeded) for r in results) == 9
    assert await _user_used(db, user_id) == 3 * _TURN


async def test_zero_global_ceiling_is_a_kill_switch_that_writes_nothing(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    monkeypatch.setattr(ai_quota_service, "_disabled_logged", False)
    user_id = uuid.uuid4()
    with caplog.at_level(logging.WARNING, logger=ai_quota_service.logger.name):
        for _ in range(3):
            with pytest.raises(AiQuotaExceeded) as refused:
                await ai_quota_service.reserve(user_id, AiCallKind.TURN)

    assert refused.value.code == AI_DISABLED_CODE
    assert refused.value.retry_after_seconds is None
    assert "midnight" not in refused.value.message
    assert await _user_used(db, user_id) == 0
    assert len([r for r in caplog.records if r.levelno >= logging.WARNING]) == 1, "logged once per process"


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


def test_format_duration() -> None:
    assert format_duration(18_720) == "5h 12m"
    assert format_duration(30) == "1m"
    assert format_duration(600) == "10m"


# ---------------------------------------------------------------------------
# Reconciliation signal
# ---------------------------------------------------------------------------


async def test_reconciliation_logs_estimated_against_real_once_a_day(
    db: AsyncSession, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ai_spend_reconciliation, "_checked_for", None)
    with caplog.at_level(logging.INFO, logger=ai_spend_reconciliation.logger.name):
        await ai_spend_reconciliation.log_previous_day_once(_DAY_TWO)
        await ai_spend_reconciliation.log_previous_day_once(_DAY_TWO)
        # Another process (a second worker, a restart) on the same day finds the marker taken.
        monkeypatch.setattr(ai_spend_reconciliation, "_checked_for", None)
        await ai_spend_reconciliation.log_previous_day_once(_DAY_TWO)

    lines = [r.getMessage() for r in caplog.records if "reconciliation" in r.getMessage()]
    assert len(lines) == 1
    assert "estimated_usd=0.00 real_usd=0.00" in lines[0]
    assert str(_DAY_ONE) in lines[0]


# ---------------------------------------------------------------------------
# Refinement turns charge only when Claude is about to run
# ---------------------------------------------------------------------------


@pytest.mark.usefixtures("small_caps")
async def test_a_cached_proposal_is_served_without_a_charge(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id, session = await _setup(db, user_factory, _two_targets())
    session.target_index = 1  # _setup cached a proposal for every target from 1
    await db.commit()
    rewrite = AsyncMock()
    with _patch_rewrite(rewrite):
        await session_helpers._generate_next_proposal(
            db, session, user_id=user_id, hint=None, use_cache=True,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, charge_quota=True,
        )
    rewrite.assert_not_awaited()
    assert await _user_used(db, user_id) == 0


@pytest.mark.usefixtures("small_caps")
async def test_a_cache_miss_charges_one_turn_before_claude(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id, session = await _setup(db, user_factory, _two_targets())
    rewrite = AsyncMock(return_value=_fresh_rewrite())
    with _patch_rewrite(rewrite):
        await session_helpers._generate_next_proposal(
            db, session, user_id=user_id, hint=None, use_cache=True,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, charge_quota=True,
        )
    rewrite.assert_awaited_once()
    assert await _user_used(db, user_id) == _TURN


@pytest.mark.usefixtures("small_caps")
async def test_a_turn_over_quota_never_reaches_claude(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id, session = await _setup(db, user_factory, _two_targets())
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    rewrite = AsyncMock(return_value=_fresh_rewrite())
    with _patch_rewrite(rewrite), pytest.raises(AiQuotaExceeded):
        await session_helpers._generate_next_proposal(
            db, session, user_id=user_id, hint=None, use_cache=False,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, charge_quota=True,
        )
    rewrite.assert_not_awaited()


@pytest.mark.usefixtures("small_caps")
async def test_a_saved_action_answers_200_with_the_refusal_when_the_next_turn_is_over_quota(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    session = await _make_session(db, user_id, _two_targets())
    for _ in range(3):
        await ai_quota_service.reserve(user_id, AiCallKind.TURN)
    rewrite = AsyncMock(return_value=_fresh_rewrite())
    with _patch_rewrite(rewrite):
        async with await as_user(user) as authed:
            response = await authed.post(f"/resume-refinement/sessions/{session.id}/skip", json={})

    assert response.status_code == 200
    body = response.json()
    assert body["target_index"] == 1, "the user's action must stay saved"
    assert body["ai_refusal"]["code"] == AI_USER_QUOTA_CODE
    assert body["ai_refusal"]["retry_after_seconds"] > 0
    rewrite.assert_not_awaited()


@pytest.mark.usefixtures("small_caps")
async def test_session_preparation_is_not_charged_per_call(db: AsyncSession, user_factory: UserFactory) -> None:
    user_id, session = await _setup(db, user_factory, _two_targets())
    rewrite = AsyncMock(return_value=_fresh_rewrite())
    with _patch_rewrite(rewrite):
        await session_helpers._generate_next_proposal(
            db, session, user_id=user_id, hint=None, use_cache=False,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, charge_quota=False,
        )
    rewrite.assert_awaited_once()
    assert await _user_used(db, user_id) == 0


# ---------------------------------------------------------------------------
# Over HTTP: every charged route. 429 body + Retry-After, Claude never called.
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class QuotaRoute:
    id: str
    kind: AiCallKind
    path: str
    paid_call: str
    # An error from the paid call that happens AFTER Claude ran (the charge stands). None: no such
    # failure is easy to stage, so the route is only checked with the quota already spent.
    spent_error: Exception | None
    json: dict[str, Any] | None = None
    files: bool = False
    before: tuple[tuple[str, Any], ...] = ()
    # False for a route that is only storage: refused AI stores the file, never a 429 (see test_ai_features_mode).
    refuses: bool = True


PLAIN_PAGE_HTML = "<html><body><p>" + "Senior engineer role. " * 60 + "</p></body></html>"

_SESSION = f"/resume-refinement/sessions/{uuid.uuid4()}"
ROUTES: list[QuotaRoute] = [
    QuotaRoute(
        "analyze", AiCallKind.ANALYZE, "/jobs/analyze",
        "app.services.job_analysis.job_analysis_service.analyze",
        JobAnalysisError("boom"), json={"jd_text": "Senior engineer. " * 10},
    ),
    QuotaRoute(
        "parse-jd", AiCallKind.PARSE_JD, "/applications/parse-jd",
        "app.api.applications.parse_jd", JdParseError("boom"), json={"jd_text": "Senior engineer. " * 10},
    ),
    QuotaRoute(
        "extract-from-url", AiCallKind.EXTRACT_FROM_URL, "/applications/extract-from-url",
        "app.services.extraction.jd_url_extractor.claude_fallback", JDAiExtractionError("boom"),
        json={"url": "https://boards.example.com/jobs/1"},
        # A page with no schema.org data and enough text, so the Claude fallback is reached.
        before=(("app.services.extraction.jd_url_extractor.fetch_html", PLAIN_PAGE_HTML),),
    ),
    QuotaRoute(
        "company-research", AiCallKind.COMPANY_RESEARCH, f"/companies/{uuid.uuid4()}/research",
        "app.services.company.company_research_service.run_claimed_research", ValueError("boom"),
        before=(
            ("app.services.company.company_research_service.claim_run", object()),
            ("app.services.company.company_research_service.release_run", None),
        ),
    ),
    QuotaRoute(
        "outreach-draft", AiCallKind.OUTREACH_DRAFT, f"/people/{uuid.uuid4()}/draft",
        "app.services.people.outreach_draft_service.draft_message", OutreachDraftError(),
        json={"kind": "connection_note"},
    ),
    QuotaRoute(
        "resume-upload", AiCallKind.RESUME_UPLOAD, "/resumes",
        "app.api.resumes.create_upload", None, files=True, refuses=False,
    ),
    QuotaRoute(
        "refinement-start", AiCallKind.PREPARE, "/resume-refinement/sessions",
        "app.services.resume_refinement.session_service.start_session", None,
        json={"source_resume_job_id": str(uuid.uuid4())},
    ),
    QuotaRoute(
        "refinement-retry-preparation", AiCallKind.PREPARE, f"{_SESSION}/retry-preparation",
        "app.services.resume_refinement.session_service.retry_preparation", None,
    ),
]
_ROUTE_PARAMS = [pytest.param(r, id=r.id) for r in ROUTES if r.refuses]
_SPENT_PARAMS = [pytest.param(r, id=r.id) for r in ROUTES if r.spent_error is not None and r.refuses]
_UPLOAD = {"file": ("resume.pdf", b"%PDF-1.4 stub", "application/pdf")}


async def _post(client: AsyncClient, route: QuotaRoute):
    if route.files:
        return await client.post(route.path, files=_UPLOAD)
    return await client.post(route.path, json=route.json)


def _stub(route: QuotaRoute, stack: Any, *, error: Exception | None = None, result: Any = None) -> AsyncMock:
    for target, value in route.before:
        stack.enter_context(patch(target, new=AsyncMock(return_value=value)))
    mock = AsyncMock(side_effect=error) if error is not None else AsyncMock(return_value=result)
    stack.enter_context(patch(route.paid_call, new=mock))
    return mock


@pytest.mark.parametrize("route", _SPENT_PARAMS)
async def test_route_allows_up_to_quota_then_429s_before_claude(
    route: QuotaRoute, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Room for exactly one call of this kind.
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_CALL_WEIGHTS[route.kind])
    user = await user_factory()
    with ExitStack() as stack:
        paid = _stub(route, stack, error=route.spent_error)
        async with await as_user(user) as authed:
            first = await _post(authed, route)
            assert first.status_code != 429, "the call at the quota must go through"
            assert paid.await_count == 1

            second = await _post(authed, route)

    assert second.status_code == 429
    detail = second.json()["detail"]
    assert detail["code"] == AI_USER_QUOTA_CODE
    assert int(second.headers["Retry-After"]) == detail["retry_after_seconds"] > 0
    assert paid.await_count == 1, "Claude ran on a refused call"


@pytest.mark.parametrize("route", _ROUTE_PARAMS)
async def test_route_with_the_quota_spent_is_429_and_never_calls_claude(
    route: QuotaRoute, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    while True:
        try:
            await ai_quota_service.reserve(user_id, AiCallKind.TURN)
        except AiQuotaExceeded:
            break
    with ExitStack() as stack:
        paid = _stub(route, stack, error=route.spent_error or RuntimeError("must not run"))
        async with await as_user(user) as authed:
            response = await _post(authed, route)
    assert response.status_code == 429
    assert response.json()["detail"]["code"] == AI_USER_QUOTA_CODE
    assert paid.await_count == 0


@pytest.mark.parametrize("route", _ROUTE_PARAMS)
async def test_route_over_the_global_ceiling_is_429_and_the_kill_switch_has_no_retry_after(
    route: QuotaRoute, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = await user_factory()
    with ExitStack() as stack:
        paid = _stub(route, stack, error=route.spent_error or RuntimeError("must not run"))
        monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
        async with await as_user(user) as authed:
            off = await _post(authed, route)
        assert off.status_code == 429
        assert off.json()["detail"]["code"] == AI_DISABLED_CODE
        assert "Retry-After" not in off.headers
        assert "retry_after_seconds" not in off.json()["detail"]

        monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.01)  # below any call's cost
        async with await as_user(user) as authed:
            full = await _post(authed, route)
    assert full.status_code == 429
    assert full.json()["detail"]["code"] == AI_GLOBAL_QUOTA_CODE
    assert int(full.headers["Retry-After"]) > 0
    assert paid.await_count == 0


# --- refunds: a request refused before Claude gives the charge back ---------


@dataclass(frozen=True)
class RefundCase:
    id: str
    route_id: str
    result: Any = None
    error: Exception | None = None


_REFUNDS = [
    RefundCase("analyze-invalid-url", "analyze", error=JobAnalysisInvalidUrlError("bad")),
    RefundCase("outreach-person-missing", "outreach-draft", result=None),
    RefundCase("upload-rejected", "resume-upload", error=ResumeRejected("exceeds the size limit")),
    RefundCase("start-bad-source", "refinement-start", error=SourceJobNotFound("missing")),
]


@pytest.mark.parametrize("case", [pytest.param(c, id=c.id) for c in _REFUNDS])
async def test_a_request_refused_before_claude_hands_the_charge_back(
    case: RefundCase, user_factory: UserFactory, as_user: AsUser, db: AsyncSession,
) -> None:
    route = next(r for r in ROUTES if r.id == case.route_id)
    user = await user_factory()
    with ExitStack() as stack:
        _stub(route, stack, error=case.error, result=case.result)
        async with await as_user(user) as authed:
            response = await _post(authed, route)
    assert response.status_code != 429
    assert await _user_used(db, uuid.UUID(user["id"])) == 0
    assert await _global_used(db) == 0


_EXTRACT = "/applications/extract-from-url"
_FETCH_HTML = "app.services.extraction.jd_url_extractor.fetch_html"
_CLAUDE_FALLBACK = "app.services.extraction.jd_url_extractor.claude_fallback"
_SCHEMA_PAGE_HTML = (
    '<html><head><script type="application/ld+json">'
    '{"@context": "https://schema.org/", "@type": "JobPosting", "title": "Backend Engineer",'
    ' "description": "<p>Build APIs.</p>", "hiringOrganization": {"@type": "Organization", "name": "Acme"}}'
    "</script></head><body><p>" + "Senior engineer role. " * 60 + "</p></body></html>"
)


async def test_url_extract_reading_schema_org_costs_nothing_even_with_the_quota_spent(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    while True:
        try:
            await ai_quota_service.reserve(user_id, AiCallKind.TURN)
        except AiQuotaExceeded:
            break
    used_before = await _user_used(db, user_id)
    with patch(_FETCH_HTML, new=AsyncMock(return_value=_SCHEMA_PAGE_HTML)), patch(
        _CLAUDE_FALLBACK, new=AsyncMock(),
    ) as claude:
        async with await as_user(user) as authed:
            response = await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
    assert response.status_code == 200
    assert response.json()["title"] == "Backend Engineer"
    assert claude.await_count == 0
    assert await _user_used(db, user_id) == used_before


async def test_url_extract_charges_once_when_the_claude_fallback_runs(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    fallback = AsyncMock(side_effect=JDAiExtractionError("boom"))
    with patch(_FETCH_HTML, new=AsyncMock(return_value=PLAIN_PAGE_HTML)), patch(_CLAUDE_FALLBACK, new=fallback):
        async with await as_user(user) as authed:
            await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
    assert fallback.await_count == 1
    assert await _user_used(db, uuid.UUID(user["id"])) == AI_CALL_WEIGHTS[AiCallKind.EXTRACT_FROM_URL]


_ANALYZE = "/jobs/analyze"
_ANALYZE_BODY = {"url": "https://boards.example.com/jobs/1"}
_BUILD_ANALYSIS = "app.services.job_analysis.job_analysis_service._build_analysis"


def _extracted() -> ExtractedJD:
    return ExtractedJD(
        title="Backend Engineer", company="Acme", company_website=None, company_logo_url=None,
        location=None, description_html="<p>Build APIs.</p>", requirements_text=None, summary=None,
        source_url="https://boards.example.com/jobs/1",
    )


async def test_analyzing_a_url_the_schema_read_handles_charges_only_the_analysis(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    with (
        patch(_FETCH_HTML, new=AsyncMock(return_value=_SCHEMA_PAGE_HTML)),
        patch(_BUILD_ANALYSIS, new=AsyncMock(side_effect=JobAnalysisError("boom"))),
    ):
        async with await as_user(user) as authed:
            await authed.post(_ANALYZE, json=_ANALYZE_BODY)
    assert await _user_used(db, uuid.UUID(user["id"])) == AI_CALL_WEIGHTS[AiCallKind.ANALYZE]


async def test_analyzing_a_url_that_needs_the_claude_fallback_charges_both_calls(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    with (
        patch(_FETCH_HTML, new=AsyncMock(return_value=PLAIN_PAGE_HTML)),
        patch(_CLAUDE_FALLBACK, new=AsyncMock(return_value=_extracted())),
        patch(_BUILD_ANALYSIS, new=AsyncMock(side_effect=JobAnalysisError("boom"))),
    ):
        async with await as_user(user) as authed:
            await authed.post(_ANALYZE, json=_ANALYZE_BODY)
    expected = AI_CALL_WEIGHTS[AiCallKind.ANALYZE] + AI_CALL_WEIGHTS[AiCallKind.EXTRACT_FROM_URL]
    assert await _user_used(db, uuid.UUID(user["id"])) == expected


async def test_analyzing_a_url_that_cannot_be_fetched_charges_nothing(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    with patch(_FETCH_HTML, new=AsyncMock(side_effect=JDFetchError("upstream 500"))):
        async with await as_user(user) as authed:
            response = await authed.post(_ANALYZE, json=_ANALYZE_BODY)
    assert response.status_code == 502
    assert await _user_used(db, uuid.UUID(user["id"])) == 0


async def test_analyzing_a_url_whose_claude_fallback_fails_keeps_only_the_fallback_charge(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    scoring = AsyncMock()
    with (
        patch(_FETCH_HTML, new=AsyncMock(return_value=PLAIN_PAGE_HTML)),
        patch(_CLAUDE_FALLBACK, new=AsyncMock(side_effect=JDAiExtractionError("boom"))),
        patch(_BUILD_ANALYSIS, new=scoring),
    ):
        async with await as_user(user) as authed:
            response = await authed.post(_ANALYZE, json=_ANALYZE_BODY)
    assert response.status_code == 502
    scoring.assert_not_awaited()
    # Claude ran once (the fallback), so that call stays charged; the analysis never started.
    assert await _user_used(db, uuid.UUID(user["id"])) == AI_CALL_WEIGHTS[AiCallKind.EXTRACT_FROM_URL]


async def test_a_refused_url_fallback_hands_the_analysis_charge_back(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Room for the analysis but not the fallback call that follows it.
    monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    spent = AI_MAX_CALL_WEIGHT - AI_CALL_WEIGHTS[AiCallKind.ANALYZE]
    await _consume_units(user_id, spent)
    fallback = AsyncMock(return_value=_extracted())
    with patch(_FETCH_HTML, new=AsyncMock(return_value=PLAIN_PAGE_HTML)), patch(_CLAUDE_FALLBACK, new=fallback):
        async with await as_user(user) as authed:
            response = await authed.post(_ANALYZE, json=_ANALYZE_BODY)
    assert response.status_code == 429
    assert fallback.await_count == 0
    assert await _user_used(db, user_id) == spent


async def test_url_extract_that_fails_before_claude_charges_nothing(
    db: AsyncSession, user_factory: UserFactory, as_user: AsUser,
) -> None:
    user = await user_factory()
    with patch(_FETCH_HTML, new=AsyncMock(side_effect=JDFetchError("upstream 500"))):
        async with await as_user(user) as authed:
            response = await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
    assert response.status_code == 502
    assert await _user_used(db, uuid.UUID(user["id"])) == 0


async def test_account_deletion_removes_only_that_users_counter(
    db: AsyncSession, user_factory: UserFactory, small_caps: None,
) -> None:
    registered = await user_factory()
    user = await db.get(User, uuid.UUID(str(registered["id"])))
    other = uuid.uuid4()
    await ai_quota_service.reserve(user.id, AiCallKind.TURN)
    await ai_quota_service.reserve(other, AiCallKind.TURN)

    await account_deletion_service.prepare_deletion(db, user)

    assert await _user_used(db, user.id) == 0
    assert await _user_used(db, other) == _TURN


def test_reconciliation_counts_the_background_scoring_the_global_ceiling_now_charges() -> None:
    assert "discovery_score" in AI_RECONCILED_CONTEXT_TYPES
    assert "job_analysis" in AI_RECONCILED_CONTEXT_TYPES
