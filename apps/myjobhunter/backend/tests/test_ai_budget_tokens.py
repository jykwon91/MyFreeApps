"""Every Claude call needs a budget: a request's charge or a background job's allowance.

``claude_service`` refuses a call with no budget, one taken for another user, one whose kind or job
does not cover the call, and any call once AI is switched off; nothing reaches the SDK, the call
tracker or ``extraction_logs``. The budgets are minted only by the quota and access services, and
every charged route hands its own charge down.
"""
from __future__ import annotations

import ast
import logging
import uuid
from contextlib import ExitStack
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import pytest
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_KIND_CONTEXT_TYPES,
    AI_RECONCILED_CONTEXT_TYPES,
    BACKGROUND_JOB_CONTEXT_TYPES,
    AiCallKind,
    BackgroundAiJob,
)
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.models.system.extraction_log import ExtractionLog
from app.models.user.user import User
from app.services.ai_usage import claude_call_tracker
from app.services.ai_usage.ai_budget_check import check_budget
from app.services.ai_usage.ai_budget_refused import AiBudgetRefused
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.extraction import claude_service
from tests.ai_budget_fixtures import allowance_for, charge_for
from tests.ai_guard_checker import APP, BACKEND
from tests.ai_route_cases import ROUTE_BY_ID, post_to_route, stub_route

_USER = uuid.uuid4()


# --- the check --------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("budget", "context_type"),
    [
        (charge_for(_USER, AiCallKind.PARSE_JD), "jd_parse"),
        (charge_for(_USER, AiCallKind.PREPARE), "resume_critique"),
        (charge_for(_USER, AiCallKind.PREPARE), "resume_rewrite"),
        (charge_for(_USER, AiCallKind.EXTRACT_FROM_URL), "jd_url_parse"),
        (allowance_for(_USER, BackgroundAiJob.RESUME_PARSE), "resume_parse"),
        (allowance_for(_USER, BackgroundAiJob.REFINEMENT_PREPARE), "resume_rewrite"),
        (allowance_for(_USER, BackgroundAiJob.DISCOVERY_SCORE), "discovery_score"),
    ],
)
def test_a_budget_covering_the_call_passes(budget: Any, context_type: str) -> None:
    check_budget(budget, user_id=_USER, context_type=context_type)


@pytest.mark.parametrize(
    ("budget", "context_type", "reason"),
    [
        (None, "jd_parse", "no budget"),
        (MagicMock(user_id=_USER, kind=AiCallKind.PARSE_JD), "jd_parse", "no budget"),
        ({"user_id": _USER}, "jd_parse", "no budget"),
        (charge_for(uuid.uuid4(), AiCallKind.PARSE_JD), "jd_parse", "another user"),
        (allowance_for(uuid.uuid4(), BackgroundAiJob.RESUME_PARSE), "resume_parse", "another user"),
        # A cheap kind can't pay for a dear call, and a job can't pay for another job's calls.
        (charge_for(_USER, AiCallKind.PARSE_JD), "job_analysis", "does not cover"),
        (charge_for(_USER, AiCallKind.TURN), "resume_critique", "does not cover"),
        (charge_for(_USER, AiCallKind.ANALYZE), "jd_url_parse", "does not cover"),
        (allowance_for(_USER, BackgroundAiJob.DISCOVERY_SCORE), "resume_rewrite", "does not cover"),
        (allowance_for(_USER, BackgroundAiJob.RESUME_PARSE), "discovery_score", "does not cover"),
        (charge_for(_USER, AiCallKind.PARSE_JD), "an_unlisted_type", "does not cover"),
    ],
)
def test_a_budget_that_does_not_cover_the_call_is_refused_and_logged(
    budget: Any, context_type: str, reason: str, caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.ERROR), pytest.raises(AiBudgetRefused, match=reason):
        check_budget(budget, user_id=_USER, context_type=context_type)
    assert any(r.levelno == logging.ERROR and reason in r.getMessage() for r in caplog.records)


@pytest.mark.parametrize(("mode", "ceiling"), [("off", 25.0), ("everyone", 0.0)])
def test_every_budget_is_refused_once_ai_is_switched_off(
    mode: str, ceiling: float, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ai_features_mode", mode)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", ceiling)
    with pytest.raises(AiBudgetRefused, match="switched off"):
        check_budget(charge_for(_USER, AiCallKind.PARSE_JD), user_id=_USER, context_type="jd_parse")
    with pytest.raises(AiBudgetRefused, match="switched off"):
        check_budget(allowance_for(_USER, BackgroundAiJob.RESUME_PARSE), user_id=_USER, context_type="resume_parse")


def test_every_job_names_the_context_types_it_pays_for_and_they_are_reconciled() -> None:
    assert set(BACKGROUND_JOB_CONTEXT_TYPES) == set(BackgroundAiJob)
    paid = set().union(*AI_KIND_CONTEXT_TYPES.values(), *BACKGROUND_JOB_CONTEXT_TYPES.values())
    assert paid <= set(AI_RECONCILED_CONTEXT_TYPES)


# --- claude_service refuses before anything is sent -----------------------------------------------


async def test_a_refused_call_sends_nothing_notes_nothing_and_logs_nothing(db: AsyncSession) -> None:
    create = AsyncMock()
    with (
        patch.object(claude_service, "create_with_backoff", create),
        claude_call_tracker.track_request() as tracker,
        pytest.raises(AiBudgetRefused),
    ):
        await claude_service.call_claude(
            system_prompt="s", user_content="u", context_type="job_analysis", user_id=_USER,
            retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge_for(_USER, AiCallKind.PARSE_JD),
        )
    create.assert_not_awaited()
    assert tracker.context_types == []
    assert (await db.execute(select(func.count()).select_from(ExtractionLog))).scalar_one() == 0


async def test_extract_resume_refuses_an_allowance_for_another_user() -> None:
    create = AsyncMock()
    with patch.object(claude_service, "create_with_backoff", create), pytest.raises(AiBudgetRefused):
        await claude_service.extract_resume(
            "Resume", _USER, uuid.uuid4(), budget=allowance_for(uuid.uuid4(), BackgroundAiJob.RESUME_PARSE),
        )
    create.assert_not_awaited()


# --- only the quota and access services mint a budget ---------------------------------------------

_MINTERS = {
    "AiQuotaCharge": {"app/services/ai_usage/ai_quota_service.py"},
    "BackgroundAllowance": {"app/services/ai_usage/ai_access_service.py", "app/services/ai_usage/ai_quota_service.py"},
}


def _first_argument(call: ast.Call) -> str:
    first = call.args[0] if call.args else None
    return first.id.lower() if isinstance(first, ast.Name) else ""


def _constructions(source: str) -> set[str]:
    """Budget classes built in ``source``, and ``replace(...)`` of a charge or allowance (a re-targeted copy)."""
    names: set[str] = set()
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, ast.Call):
            continue
        target = node.func
        name = target.id if isinstance(target, ast.Name) else getattr(target, "attr", "")
        if name in _MINTERS:
            names.add(name)
        elif name == "replace" and any(word in _first_argument(node) for word in ("charge", "allowance")):
            names.add(name)
    return names


def test_budgets_are_constructed_only_by_their_minters() -> None:
    offenders: list[str] = []
    for path in sorted(APP.rglob("*.py")):
        relative = path.relative_to(BACKEND).as_posix()
        for name in _constructions(path.read_text()):
            if relative not in _MINTERS.get(name, set()):
                offenders.append(f"{relative} builds a {name}")
    assert offenders == []


@pytest.mark.parametrize(
    "rogue",
    [
        "BackgroundAllowance(user_id=u, job=j)",
        "ai_quota_charge.AiQuotaCharge(user_id=u)",
        "dataclasses.replace(charge, user_id=other)",
        "replace(allowance, user_id=other)",
    ],
)
def test_the_minter_scan_sees_a_forged_budget(rogue: str) -> None:
    assert _constructions(f"def f():\n    return {rogue}\n")


# --- through the real routes: each charge reaches the paid call ------------------------------------


async def _user(db: AsyncSession, user_factory: Any, *, superuser: bool) -> dict[str, Any]:
    user = await user_factory()
    await db.execute(update(User).where(User.id == uuid.UUID(user["id"])).values(is_superuser=superuser))
    await db.commit()
    return user


@pytest.mark.parametrize("superuser", [False, True], ids=["ordinary", "superuser"])
@pytest.mark.parametrize("route_id", ["analyze", "parse-jd", "extract-from-url", "company-research", "outreach-draft"])
async def test_each_charged_route_hands_its_own_charge_to_the_paid_call(
    route_id: str, superuser: bool, db: AsyncSession, user_factory: Any, as_user: Any,
) -> None:
    """``AI_FEATURES_MODE=everyone`` (conftest): an ordinary user and a superuser alike."""
    route = ROUTE_BY_ID[route_id]
    user = await _user(db, user_factory, superuser=superuser)
    with ExitStack() as stack:
        paid = stub_route(route, stack, error=route.spent_error)
        async with await as_user(user) as authed:
            await post_to_route(authed, route)
    budget = paid.await_args.kwargs["budget"]
    assert isinstance(budget, AiQuotaCharge)
    assert (budget.user_id, budget.kind) == (uuid.UUID(user["id"]), route.kind)


def _reply(text: str) -> anthropic.types.Message:
    return anthropic.types.Message.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-sonnet-4-6",
        "content": [{"type": "text", "text": text}], "stop_reason": "end_turn", "stop_sequence": None,
        "usage": {"input_tokens": 100, "output_tokens": 50},
    })


@pytest.mark.parametrize("superuser", [False, True], ids=["ordinary", "superuser"])
async def test_parse_jd_reaches_claude_with_its_charge_end_to_end(
    superuser: bool, db: AsyncSession, user_factory: Any, as_user: Any,
) -> None:
    user = await _user(db, user_factory, superuser=superuser)
    create = AsyncMock(return_value=_reply('{"title": "Engineer"}'))
    with patch.object(claude_service, "create_with_backoff", create):
        async with await as_user(user) as authed:
            response = await authed.post("/applications/parse-jd", json={"jd_text": "Senior engineer. " * 10})
    assert response.status_code == 200, response.text
    create.assert_awaited_once()
    logged = (await db.execute(select(ExtractionLog.context_type, ExtractionLog.user_id))).all()
    assert logged == [("jd_parse", uuid.UUID(user["id"]))]


async def test_a_route_that_lost_its_charge_is_refused_before_claude(
    db: AsyncSession, user_factory: Any, as_user: Any, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The backstop: a route whose guard handed down nothing calls no Claude and answers 500."""
    monkeypatch.setattr("app.api.applications.enforce_ai_quota", AsyncMock(return_value=None))
    user = await _user(db, user_factory, superuser=False)
    create = AsyncMock(return_value=_reply('{"title": "Engineer"}'))
    with patch.object(claude_service, "create_with_backoff", create):
        async with await as_user(user) as authed:
            with pytest.raises(AiBudgetRefused):
                await authed.post("/applications/parse-jd", json={"jd_text": "Senior engineer. " * 10})
    create.assert_not_awaited()
    assert (await db.execute(select(func.count()).select_from(ExtractionLog))).scalar_one() == 0
