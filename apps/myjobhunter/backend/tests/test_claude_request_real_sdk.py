"""The fit-scoring Claude request goes through the installed anthropic SDK and reaches the API.

Only the HTTP transport is faked. The real ``AsyncAnthropic`` client binds the call's keyword
arguments, so one the installed SDK does not take fails here exactly as it does in production: a
``TypeError`` before any request is sent. That is how ``temperature`` broke ``/jobs/analyze`` and
discovery scoring, while tests that mocked ``create`` passed: SDK 2.x speaks API version
``2026-10-21``, which removed ``temperature``, ``top_p`` and ``top_k``.
"""
from __future__ import annotations

import inspect
import json
import uuid
from unittest.mock import patch

import anthropic
import httpx2
import pytest
from anthropic.resources.messages import AsyncMessages
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import AiCallKind
from app.models.job_analysis.job_analysis import JobAnalysis
from app.services.extraction import claude_service
from app.services.job_analysis.job_analysis_service import score
from app.services.job_analysis.posting_facts import PostingFacts
from tests.ai_budget_fixtures import charge_for

_REPLY = {
    "verdict": "worth_considering",
    "verdict_summary": "Python experience aligns.",
    "extracted": {
        "title": "Senior Backend Engineer", "company": "Acme", "location": "Remote",
        "remote_type": "remote", "posted_salary_min": None, "posted_salary_max": None,
        "posted_salary_currency": None, "posted_salary_period": None, "summary": "Backend role.",
    },
    "dimensions": [
        {"key": "skill_match", "status": "strong", "rationale": "ok"},
        {"key": "seniority", "status": "aligned", "rationale": "ok"},
        {"key": "salary", "status": "not_disclosed", "rationale": "ok"},
        {"key": "location_remote", "status": "compatible", "rationale": "ok"},
        {"key": "work_auth", "status": "compatible", "rationale": "ok"},
    ],
    "red_flags": [],
    "green_flags": ["Python"],
}

_SAMPLING_FIELDS = {"temperature", "top_p", "top_k"}


def _fake_messages_api(sent: list[httpx2.Request]) -> httpx2.MockTransport:
    def handle(request: httpx2.Request) -> httpx2.Response:
        sent.append(request)
        body = json.loads(request.content)
        return httpx2.Response(200, json={
            "id": "msg_test", "type": "message", "role": "assistant", "model": body["model"],
            "content": [{"type": "text", "text": json.dumps(_REPLY)}],
            "stop_reason": "end_turn", "stop_sequence": None,
            "usage": {"input_tokens": 1000, "output_tokens": 200,
                      "cache_creation_input_tokens": 0, "cache_read_input_tokens": 0},
        })

    return httpx2.MockTransport(handle)


@pytest.mark.asyncio
async def test_scoring_request_is_one_the_installed_sdk_and_api_version_accept(
    db: AsyncSession, user_factory,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    sent: list[httpx2.Request] = []
    client = anthropic.AsyncAnthropic(
        api_key="test-key", base_url="http://anthropic.test", max_retries=0,
        http_client=httpx2.AsyncClient(transport=_fake_messages_api(sent)),
    )

    with patch.object(claude_service, "_get_client", return_value=client):
        analysis = await score(
            user_id, jd_text="Senior Backend Engineer at Acme. Python required.",
            facts=PostingFacts(title="Senior Backend Engineer"),
            budget=charge_for(user_id, AiCallKind.ANALYZE),
        )

    assert analysis.verdict == "worth_considering"
    assert await db.scalar(select(func.count()).select_from(JobAnalysis).where(JobAnalysis.user_id == user_id)) == 1
    assert [request.url.path for request in sent] == ["/v1/messages"]
    body = json.loads(sent[0].content)
    accepted = set(inspect.signature(AsyncMessages.create).parameters)
    assert set(body) <= accepted, f"fields the SDK's create() does not take: {set(body) - accepted}"
    assert not set(body) & _SAMPLING_FIELDS
