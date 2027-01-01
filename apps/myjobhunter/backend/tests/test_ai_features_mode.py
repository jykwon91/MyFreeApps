"""AI_FEATURES_MODE: who may use AI, across the interactive routes, the background jobs and /users/me."""
from __future__ import annotations

import json
import re
import uuid
from contextlib import ExitStack
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_features import ai_features_enabled_for
from app.core.ai_quota_constants import AI_MAX_CALL_WEIGHT, AI_NOT_ENABLED_CODE, AiCallKind, BackgroundAiJob
from app.core.ai_quota_messages import (
    AI_NOT_ENABLED_MESSAGE,
    AI_PARSING_DEFERRED_MESSAGE,
    AI_PARSING_NOT_ENABLED_MESSAGE,
    AI_PARSING_SWITCHED_OFF_MESSAGE,
)
from app.core.config import Settings, settings
from app.models.user.user import User
from app.services.ai_usage import ai_access_service, ai_quota_service
from app.services.ai_usage.ai_features_not_enabled import AiFeaturesNotEnabled
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.discovery import discovery_score_service
from app.services.extraction.jd_ai_extraction_error import JDAiExtractionError
from app.services.job_analysis.job_analysis_error import JobAnalysisError
from app.services.jobs.resume_validator import ResumeRejected
from app.services.resume_refinement import session_service
from app.services.resume_refinement.errors import PreparationFailed
from app.workers import resume_parser_worker
from tests.ai_route_cases import ROUTES, QuotaRoute, post_to_route, stub_route
from tests.refinement_session_support import setup, two_targets
from tests.fixture_types import AsUser, UserFactory

# Captured before conftest's autouse fixture swaps the scoring task for a no-op.
_REAL_SCORE_USER_INBOX = discovery_score_service.score_user_inbox


# (mode, is_superuser, allowed)
MATRIX = [
    ("off", True, False),
    ("off", False, False),
    ("superusers", True, True),
    ("superusers", False, False),
    ("everyone", True, True),
    ("everyone", False, True),
]
_MATRIX_PARAMS = [pytest.param(m, s, a, id=f"{m}-{'superuser' if s else 'normal'}") for m, s, a in MATRIX]


async def _make_user(db: AsyncSession, user_factory: UserFactory, *, superuser: bool) -> dict[str, Any]:
    user = await user_factory()
    await db.execute(update(User).where(User.id == uuid.UUID(user["id"])).values(is_superuser=superuser))
    await db.commit()
    return user


def test_default_mode_is_superusers_and_fails_closed() -> None:
    assert Settings.model_fields["ai_features_mode"].default == "superusers"


def test_an_unknown_mode_stops_the_boot() -> None:
    with pytest.raises(ValidationError):
        Settings(**{**settings.model_dump(), "ai_features_mode": "owner_only"})


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
def test_one_function_decides_by_mode_and_role(
    mode: str, superuser: bool, allowed: bool, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)

    class _User:
        is_superuser = superuser

    assert ai_features_enabled_for(_User(), settings) is allowed


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_interactive_route_is_403_before_any_charge_or_claude_call(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    reserve = AsyncMock(wraps=ai_quota_service.reserve)
    with (
        patch.object(ai_quota_service, "reserve", new=reserve),
        patch(
            "app.services.job_analysis.job_analysis_service.analyze",
            new=AsyncMock(side_effect=JobAnalysisError("boom")),
        ) as analyze,
    ):
        async with await as_user(user) as authed:
            response = await authed.post("/jobs/analyze", json={"jd_text": "Senior engineer. " * 10})

    if allowed:
        assert response.status_code == 502
        assert analyze.await_count == 1
    else:
        assert response.status_code == 403
        assert response.json()["detail"] == {"code": AI_NOT_ENABLED_CODE, "reason": AI_NOT_ENABLED_MESSAGE}
        assert reserve.await_count == 0, "a refused user must not touch the quota"
        assert analyze.await_count == 0


@pytest.mark.parametrize("route", [pytest.param(r, id=r.id) for r in ROUTES if r.refuses])
async def test_every_charged_route_is_403_for_a_user_without_ai_before_any_charge(
    route: QuotaRoute, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "superusers")
    user = await user_factory()
    reserve = AsyncMock()
    with ExitStack() as stack:
        stack.enter_context(patch.object(ai_quota_service, "reserve", new=reserve))
        paid = stub_route(route, stack, error=route.spent_error or RuntimeError("must not run"))
        async with await as_user(user) as authed:
            response = await post_to_route(authed, route)
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == AI_NOT_ENABLED_CODE
    assert reserve.await_count == 0
    assert paid.await_count == 0


_EXTRACT = "/applications/extract-from-url"
_FETCH_HTML = "app.services.extraction.jd_url_extractor.fetch_html"
_CLAUDE_FALLBACK = "app.services.extraction.jd_url_extractor.claude_fallback"
_BODY = "<p>" + "Senior engineer role. " * 60 + "</p>"
_SCHEMA_PAGE = (
    '<html><head><script type="application/ld+json">'
    '{"@context": "https://schema.org/", "@type": "JobPosting", "title": "Backend Engineer",'
    ' "description": "<p>Build APIs.</p>", "hiringOrganization": {"@type": "Organization", "name": "Acme"}}'
    f"</script></head><body>{_BODY}</body></html>"
)


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
@pytest.mark.parametrize("page", [_SCHEMA_PAGE, f"<html><body>{_BODY}</body></html>"], ids=["schema-org", "claude-fallback"])
async def test_url_extract_refuses_before_fetching_and_never_charges(
    mode: str, superuser: bool, allowed: bool, page: str, db: AsyncSession,
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    reserve = AsyncMock(wraps=ai_quota_service.reserve)
    claude = AsyncMock(side_effect=JDAiExtractionError("stop after the Claude call"))
    with (
        patch.object(ai_quota_service, "reserve", new=reserve),
        patch(_FETCH_HTML, new=AsyncMock(return_value=page)) as fetch,
        patch(_CLAUDE_FALLBACK, new=claude),
    ):
        async with await as_user(user) as authed:
            response = await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
    if allowed:
        assert fetch.await_count == 1
        assert response.status_code in (200, 502)
    else:
        assert response.status_code == 403
        assert response.json()["detail"]["code"] == AI_NOT_ENABLED_CODE
        assert fetch.await_count == 0, "a refused caller must cause no outbound fetch"
        assert reserve.await_count == 0
        assert claude.await_count == 0


async def test_url_extract_reads_the_mode_on_every_request(
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = await user_factory()
    with patch(_FETCH_HTML, new=AsyncMock(return_value=_SCHEMA_PAGE)) as fetch:
        async with await as_user(user) as authed:
            monkeypatch.setattr(settings, "ai_features_mode", "everyone")
            opened = await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
            monkeypatch.setattr(settings, "ai_features_mode", "off")
            closed = await authed.post(_EXTRACT, json={"url": "https://boards.example.com/jobs/1"})
    assert opened.status_code == 200
    assert closed.status_code == 403
    assert fetch.await_count == 1


async def test_a_refinement_turn_is_403_for_a_normal_user_before_the_service_runs(
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "superusers")
    user = await user_factory()
    with patch("app.services.resume_refinement.session_service.accept_pending", new=AsyncMock()) as accept:
        async with await as_user(user) as authed:
            response = await authed.post(f"/resume-refinement/sessions/{uuid.uuid4()}/accept")
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == AI_NOT_ENABLED_CODE
    assert accept.await_count == 0


async def test_company_research_releases_nothing_it_never_claimed(
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "superusers")
    user = await user_factory()
    with patch("app.services.company.company_research_service.claim_run", new=AsyncMock()) as claim:
        async with await as_user(user) as authed:
            response = await authed.post(f"/companies/{uuid.uuid4()}/research")
    assert response.status_code == 403
    assert claim.await_count == 0


@pytest.mark.parametrize("mode", ["off", "superusers"])
async def test_a_resume_upload_is_still_accepted_without_a_charge_when_ai_is_not_enabled(
    mode: str, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await user_factory()
    reserve = AsyncMock()
    with (
        patch.object(ai_quota_service, "reserve", new=reserve),
        patch("app.api.resumes.create_upload", new=AsyncMock(side_effect=ResumeRejected("not a resume"))) as create,
    ):
        async with await as_user(user) as authed:
            response = await authed.post(
                "/resumes", files={"file": ("resume.pdf", b"%PDF-1.4 stub", "application/pdf")},
            )
    assert response.status_code == 415, "the upload itself is not refused"
    assert create.await_count == 1
    assert reserve.await_count == 0


def _storage() -> MagicMock:
    storage = MagicMock()
    storage.generate_key.return_value = "resumes/k/resume.pdf"
    storage.upload_file.return_value = "resumes/k/resume.pdf"
    return storage


async def _upload_a_pdf(authed: AsyncClient, storage: MagicMock) -> Any:
    with patch("app.services.jobs.resume_upload_service.get_storage", return_value=storage):
        return await authed.post("/resumes", files={"file": ("resume.pdf", b"%PDF-1.4 " + b"A" * 100, "application/pdf")})


async def test_an_upload_for_a_user_without_ai_is_stored_and_never_parsed(
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "superusers")
    user = await user_factory()
    storage = _storage()
    async with await as_user(user) as authed:
        response = await _upload_a_pdf(authed, storage)
    assert response.status_code == 201
    assert response.json()["status"] == "failed"
    assert response.json()["error_message"] == AI_PARSING_NOT_ENABLED_MESSAGE
    assert storage.upload_file.call_count == 1


@pytest.mark.parametrize(
    ("spent", "expected"),
    [("user_cap", AI_PARSING_DEFERRED_MESSAGE), ("kill_switch", AI_PARSING_SWITCHED_OFF_MESSAGE)],
)
async def test_an_upload_over_the_cap_or_with_ai_switched_off_is_stored_not_429d(
    spent: str, expected: str, user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "everyone")
    user = await user_factory()
    if spent == "kill_switch":
        monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    else:
        monkeypatch.setattr(settings, "ai_user_daily_units", AI_MAX_CALL_WEIGHT)
        while True:
            try:
                await ai_quota_service.reserve(uuid.UUID(user["id"]), AiCallKind.TURN)
            except AiQuotaExceeded:
                break
    storage = _storage()
    async with await as_user(user) as authed:
        response = await _upload_a_pdf(authed, storage)
    assert response.status_code == 201
    assert response.json()["status"] == "failed"
    assert response.json()["error_message"] == expected
    assert storage.upload_file.call_count == 1


async def test_an_upload_within_quota_is_queued_for_parsing(
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", "everyone")
    user = await user_factory()
    async with await as_user(user) as authed:
        response = await _upload_a_pdf(authed, _storage())
    assert response.status_code == 201
    assert response.json()["status"] == "queued"


# --- background paths ------------------------------------------------------


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_background_access_check_follows_the_same_rule(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    allowance = await ai_access_service.background_allowance(uuid.UUID(user["id"]), BackgroundAiJob.RESUME_PARSE)
    assert (allowance is not None) is allowed


async def test_background_access_check_is_false_for_a_deleted_user() -> None:
    assert await ai_access_service.background_allowance(uuid.uuid4(), BackgroundAiJob.RESUME_PARSE) is None


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_resume_parse_calls_claude_only_for_an_allowed_user(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    extract = AsyncMock(side_effect=RuntimeError("stop after the Claude call"))
    with (
        patch.object(resume_parser_worker, "get_storage"),
        patch.object(resume_parser_worker.async_storage, "download_file", new=AsyncMock(return_value=b"x")),
        patch.object(resume_parser_worker, "extract_text", new=AsyncMock(return_value=("text", 4))),
        patch.object(resume_parser_worker, "extract_resume", new=extract),
    ):
        expected = RuntimeError if allowed else AiFeaturesNotEnabled
        with pytest.raises(expected):
            await resume_parser_worker._run_extraction(
                job_id=uuid.uuid4(), user_id=uuid.UUID(user["id"]), profile_id=uuid.uuid4(),
                file_path="k", content_type="application/pdf", claimed_at=None,
            )
    assert extract.await_count == (1 if allowed else 0)


def test_the_parse_job_of_a_blocked_user_says_ai_parsing_is_not_enabled() -> None:
    assert resume_parser_worker._failure_message(AiFeaturesNotEnabled()) == AI_PARSING_NOT_ENABLED_MESSAGE


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_discovery_scoring_skips_a_blocked_user_and_leaves_listings_unscored(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    with patch(
        "app.services.discovery.discovery_prefilter_service.rank_unscored_for_user",
        new=AsyncMock(return_value=MagicMock(rows=[])),
    ) as rank:
        await _REAL_SCORE_USER_INBOX(uuid.UUID(user["id"]))
    assert rank.await_count == (1 if allowed else 0)


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_refinement_preparation_calls_claude_only_for_an_allowed_user(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    user_id = uuid.UUID(user["id"])
    _, session = await setup(db, user_factory, two_targets())
    session.improvement_targets = None  # the critique pass has not run yet
    await db.commit()
    critique = AsyncMock(side_effect=RuntimeError("stop after the Claude call"))
    with patch("app.services.resume_refinement.session_lifecycle_service.critique_service.run_critique", new=critique):
        expected = RuntimeError if allowed else PreparationFailed
        with pytest.raises(expected):
            await session_service.prepare_session(db=db, session=session, user_id=user_id)
    assert critique.await_count == (1 if allowed else 0)


# --- /users/me -------------------------------------------------------------


@pytest.mark.parametrize(("mode", "superuser", "allowed"), _MATRIX_PARAMS)
async def test_me_reports_ai_enabled_from_the_same_rule(
    mode: str, superuser: bool, allowed: bool, db: AsyncSession,
    user_factory: UserFactory, as_user: AsUser, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    user = await _make_user(db, user_factory, superuser=superuser)
    async with await as_user(user) as authed:
        response = await authed.get("/users/me")
    assert response.status_code == 200
    assert response.json()["ai_enabled"] is allowed


def test_the_clients_copy_of_the_stored_upload_refusals_matches_the_backend() -> None:
    source = (Path(__file__).resolve().parents[2] / "api-client/src/constants/resumeParsingRefusals.ts").read_text()
    array = re.search(r"RESUME_PARSING_REFUSALS: readonly string\[\] = \[(.*?)\];", source, re.DOTALL)
    assert array is not None, "the client's refusal list was not found"
    client_copy = json.loads(f"[{array.group(1).strip().rstrip(',')}]")
    assert len(client_copy) == len(set(client_copy))
    assert set(client_copy) == {
        AI_PARSING_NOT_ENABLED_MESSAGE, AI_PARSING_DEFERRED_MESSAGE, AI_PARSING_SWITCHED_OFF_MESSAGE,
    }
