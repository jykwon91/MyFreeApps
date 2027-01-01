"""Company research's two searches are all counted however the run ends, and the route answers a spent ceiling.

Real Postgres; only the HTTP client and (for the route) the search itself are stubbed.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime, timezone
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import anyio
import httpx
import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, utc_today
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import AI_GLOBAL_QUOTA_CODE, GLOBAL_BUCKET, REAL_SPEND_BUCKET, TAVILY_CONTEXT_TYPE, AiCallKind
from app.core.config import settings
from app.core.tavily_pricing_constants import TAVILY_ADVANCED_SEARCH_CREDITS, TAVILY_USD_PER_CREDIT
from app.models.system.extraction_log import ExtractionLog
from app.services.ai_usage import ai_quota_service, real_spend_ledger, tavily_spend
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.company import company_research_service
from app.services.company.research_run_claim import ResearchRunClaim
from tests.ai_budget_fixtures import charge_for
from tests.fixture_types import UserFactory

_SEARCH_MICRO = round(TAVILY_ADVANCED_SEARCH_CREDITS * TAVILY_USD_PER_CREDIT * 1_000_000)
_OK = {"results": [{"url": "https://glassdoor.com/reviews/acme", "title": "t", "content": "c", "score": 0.9}]}


@pytest.fixture(autouse=True)
async def _empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 10.0)
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", 0.0)
    await db.execute(delete(DailyUsageCounter))
    await db.commit()


def _response(*, status: int = 200) -> MagicMock:
    response = MagicMock()
    response.json.return_value = _OK
    response.content = b"{}"
    if status >= 400:
        request = httpx.Request("POST", "https://api.tavily.com/search")
        response.raise_for_status.side_effect = httpx.HTTPStatusError(
            "failed", request=request, response=httpx.Response(status, request=request),
        )
    return response


def _patched(post: Any) -> Any:
    client = AsyncMock()
    client.post = AsyncMock(side_effect=post)
    client.__aenter__ = AsyncMock(return_value=client)
    client.__aexit__ = AsyncMock(return_value=False)
    return patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=client)


async def _claim(user_factory: UserFactory) -> tuple[ResearchRunClaim, Any]:
    user_id = uuid.UUID(str((await user_factory())["id"]))
    claim = ResearchRunClaim(
        company_id=uuid.uuid4(), user_id=user_id, company_name="Acme", primary_domain="acme.example.com",
        claimed_at=datetime.now(timezone.utc),
    )
    return claim, charge_for(user_id, AiCallKind.COMPANY_RESEARCH)


async def _counted(db: AsyncSession) -> tuple[int, int]:
    """(ledger micro-USD, tavily_search log rows) once every counting task has finished."""
    while tavily_spend._pending_counts:  # noqa: SLF001 - the counts land just after a cancelled request unwinds
        await asyncio.gather(*list(tavily_spend._pending_counts))
    db.expire_all()
    rows = (await db.execute(select(ExtractionLog).where(ExtractionLog.context_type == TAVILY_CONTEXT_TYPE))).scalars()
    return await get_daily_usage(db, bucket=REAL_SPEND_BUCKET, today=utc_today()), len(list(rows))


def _park_until_cancelled(on_both_sent: Callable[[], None]) -> Callable[..., Awaitable[MagicMock]]:
    """A ``post`` that parks until cancelled, and calls ``on_both_sent`` once both searches are in flight."""
    sent = 0

    async def post(*_args: Any, **_kwargs: Any) -> MagicMock:
        nonlocal sent
        sent += 1
        if sent == 2:
            on_both_sent()
        await asyncio.Event().wait()
        raise AssertionError("unreachable: the search is cancelled while parked")

    return post


async def test_both_searches_are_counted_when_the_request_task_is_cancelled(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    claim, budget = await _claim(user_factory)
    both = asyncio.Event()
    post = _park_until_cancelled(both.set)
    with _patched(post):
        task = asyncio.create_task(company_research_service._search(claim, budget))  # noqa: SLF001
        await both.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
    assert await _counted(db) == (2 * _SEARCH_MICRO, 2)


async def test_both_searches_are_counted_when_the_request_scope_is_cancelled(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """Starlette's BaseHTTPMiddleware cancels a disconnected client's request through an anyio scope."""
    claim, budget = await _claim(user_factory)
    with anyio.CancelScope() as scope:
        post = _park_until_cancelled(scope.cancel)
        with _patched(post):
            await company_research_service._search(claim, budget)  # noqa: SLF001
    assert scope.cancelled_caught
    assert await _counted(db) == (2 * _SEARCH_MICRO, 2)


async def test_a_refused_search_waits_for_the_other_before_the_run_fails(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """The second search is already sent and billed; the route may only refund once it has finished."""
    claim, budget = await _claim(user_factory)
    refused_first = asyncio.Event()

    async def post(*_args: Any, **kwargs: Any) -> MagicMock:
        if "include_domains" in kwargs["json"]:
            refused_first.set()
            return _response(status=429)
        await refused_first.wait()
        for _ in range(20):  # still running when a gather that stops at the first failure has raised
            await asyncio.sleep(0)
        return _response()

    record = AsyncMock(wraps=real_spend_ledger.record)
    with _patched(post), patch.object(real_spend_ledger, "record", record), pytest.raises(httpx.HTTPStatusError):
        await company_research_service._search(claim, budget)  # noqa: SLF001
    # No await since the failure surfaced: the other search has already been counted.
    record.assert_awaited_once()
    assert await _counted(db) == (_SEARCH_MICRO, 1)


async def test_the_route_answers_a_spent_ceiling_with_429_and_refunds_once(
    user_factory: UserFactory, as_user: Any, db: AsyncSession,
) -> None:
    user = await user_factory()
    async with await as_user(user) as authed:
        created = await authed.post("/companies", json={"name": "Acme", "primary_domain": "acme.example.com"})
        assert created.status_code == 201, created.text
        refund = AsyncMock(wraps=ai_quota_service.refund)
        ceiling = AiQuotaExceeded(code=AI_GLOBAL_QUOTA_CODE, message="at capacity", retry_after_seconds=60)
        with (
            patch("app.services.company.company_research_service.search_company", new=AsyncMock(side_effect=ceiling)),
            patch("app.services.company.company_research_service.search_company_overview", new=AsyncMock(return_value=[])),
            patch.object(ai_quota_service, "refund", refund),
        ):
            response = await authed.post(f"/companies/{created.json()['id']}/research")

    assert response.status_code == 429, response.text
    assert response.json()["detail"]["code"] == AI_GLOBAL_QUOTA_CODE
    refund.assert_awaited_once()
    assert await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=utc_today()) == 0
