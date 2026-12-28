"""Resume parsing and rewriting log counts and positions, never the resume's own words.

WARNING lines become Sentry events, so employers, titles, schools, GPAs, dates and the guard's
unsourced terms stay on the rows the user sees and out of the log.
"""
import logging
import uuid
from decimal import Decimal
from typing import Any
from unittest.mock import AsyncMock, patch

import pytest

from app.core.ai_quota_constants import BackgroundAiJob
from app.core.claude_retry_constants import WORKER_CLAUDE_RETRY
from app.services.resume_refinement import rewrite_service
from tests.ai_budget_fixtures import allowance_for
from tests.fixture_types import AsUser, UserFactory
from tests.resume_parse_support import upload_and_process

_RESUME_WORDS = ("37%", "Initech", "Underwater Basket", "3.97", "Summer of", "Platypus Inc", "Test Corp")


def _warnings(caplog: pytest.LogCaptureFixture) -> str:
    return "\n".join(r.getMessage() for r in caplog.records if r.levelno >= logging.WARNING)


def _assert_no_resume_words(caplog: pytest.LogCaptureFixture) -> None:
    text = _warnings(caplog)
    leaked = [word for word in _RESUME_WORDS if word in text]
    assert not leaked, f"resume text in a WARNING: {leaked}\n{text}"


async def test_a_parse_with_flags_skips_and_bad_dates_logs_no_resume_text(
    user_factory: UserFactory, as_user: AsUser, caplog: pytest.LogCaptureFixture,
) -> None:
    response = {
        "work_history": [
            {"company": "Test Corp", "title": "Engineer", "starts_on": "Summer of 2019",
             "bullets": ["Grew revenue 37% at Initech Holdings"]},
            {"company": "Platypus Inc", "title": "", "bullets": ["Ran Initech's billing"]},
        ],
        "education": [
            {"school": "", "degree": "B.S. Underwater Basket Weaving", "gpa": "3.97", "starts_on": "Summer of 2012"},
            {"school": "State University", "starts_on": "Summer of 2012"},
        ],
        "skills": [], "summary": None, "headline": None,
    }
    with caplog.at_level(logging.WARNING):
        await upload_and_process(as_user, await user_factory(), response)

    text = _warnings(caplog)
    assert "provenance flagged 2 item(s) with 3 unsourced term(s)" in text
    assert "Skipping work_history entry 1: missing company or title" in text
    assert "Skipping education entry 0: missing school" in text
    assert "Could not parse a starts_on date" in text and "Could not parse a starts_on year" in text
    _assert_no_resume_words(caplog)


async def test_a_flagged_rewrite_logs_the_count_not_the_terms(caplog: pytest.LogCaptureFixture) -> None:
    parsed = {"kind": "proposal", "rewritten_text": "Grew revenue 37% at Initech Holdings", "rationale": "Scope."}
    reply = {"parsed": parsed, "input_tokens": 1, "output_tokens": 1, "cost_usd": Decimal("0")}
    session_id = uuid.uuid4()
    user_id = uuid.uuid4()
    with (
        patch.object(rewrite_service, "call_claude_with_meta", new=AsyncMock(return_value=reply)),
        caplog.at_level(logging.WARNING),
    ):
        result: dict[str, Any] = await rewrite_service.run_rewrite(
            resume_markdown="# Jane\n\n- Built billing\n",
            target={"section": "Experience", "current_text": "Built billing", "improvement_type": "add_metric"},
            hint=None, user_id=user_id, session_id=session_id, retry_policy=WORKER_CLAUDE_RETRY,
            budget=allowance_for(user_id, BackgroundAiJob.REFINEMENT_PREPARE),
        )

    assert result["hallucination_flagged"]
    assert f"flagged {len(result['hallucination_flagged'])} term(s) in a proposal for session {session_id}" in _warnings(caplog)
    _assert_no_resume_words(caplog)
