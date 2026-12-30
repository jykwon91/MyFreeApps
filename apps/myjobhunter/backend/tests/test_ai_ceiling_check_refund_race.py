"""A charge refunded by a concurrent ceiling check pays for no call, even one whose own check had already read.

Two calls of one request run the pre-call ceiling check together. The first reads today's real spend
(still under the ceiling) and is parked right after that read; real spend then reaches the ceiling and
the second call's check refunds the shared charge (no call has been noted on it yet). When the first
resumes, its charge is refunded: it must be refused and send nothing.

Real Postgres: each check reads the ledger in its own session. The interleaving is fixed by parking the
first check on an event (after its ledger read, or as its session closes), never by timing.
"""
from __future__ import annotations

import asyncio
import contextlib
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from datetime import date
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_GLOBAL_QUOTA_CODE,
    GLOBAL_BUCKET,
    MICRO_USD_PER_USD,
    REAL_SPEND_BUCKET,
    AiCallKind,
)
from app.core.claude_retry_constants import REQUEST_PATH_CLAUDE_RETRY
from app.core.config import settings
from app.db.session import unit_of_work
from app.services.ai_usage import ai_quota_service, claude_call_tracker, real_spend_ledger
from app.services.ai_usage.ai_quota_charge import AiQuotaCharge
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.extraction import claude_service
from app.services.integrations.tavily_service import search_company, search_company_overview
from tests.fixture_types import UserFactory

_CEILING_USD = 10.0
_CEILING_MICRO = round(_CEILING_USD * MICRO_USD_PER_USD)


@pytest.fixture(autouse=True)
async def _empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", _CEILING_USD)
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", 0.0)
    await db.execute(delete(DailyUsageCounter))
    await db.commit()


def _tavily_client() -> MagicMock:
    response = MagicMock()
    response.status_code = 200
    response.json.return_value = {"results": []}
    response.content = b"{}"
    client = AsyncMock()
    client.post = AsyncMock(return_value=response)
    client.__aenter__ = AsyncMock(return_value=client)
    client.__aexit__ = AsyncMock(return_value=False)
    return client


async def _spend(micro_usd: int) -> None:
    async with unit_of_work() as db:
        await try_consume_daily_quota_amount(db, bucket=REAL_SPEND_BUCKET, cap=2**31 - 1, amount=micro_usd, day=utc_today())


class _ParkFirstLedgerRead:
    """Stands in for ``real_spend_ledger.spent_micro_usd``: the first read runs, then waits for ``resume``."""

    def __init__(self) -> None:
        self.read_done = asyncio.Event()
        self.resume = asyncio.Event()
        self.reads = 0
        self._real = real_spend_ledger.spent_micro_usd

    async def __call__(self, db: AsyncSession, day: date) -> int:
        self.reads += 1
        spent = await self._real(db, day)
        if self.reads == 1:
            self.read_done.set()
            await self.resume.wait()
        return spent


def _search(user_id: uuid.UUID, charge: AiQuotaCharge) -> Awaitable[Any]:
    return search_company("Acme", budget=charge, user_id=user_id, context_id=None)


def _claude(user_id: uuid.UUID, charge: AiQuotaCharge) -> Awaitable[Any]:
    return claude_service.call_claude(
        system_prompt="s", user_content="u", context_type="company_research", user_id=user_id,
        retry_policy=REQUEST_PATH_CLAUDE_RETRY, budget=charge,
    )


@pytest.mark.parametrize("first_call", [_search, _claude], ids=["tavily_search", "claude_call"])
async def test_a_call_whose_charge_was_refunded_during_its_ceiling_read_sends_nothing(
    first_call: Callable[[uuid.UUID, AiQuotaCharge], Awaitable[Any]],
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user_id = uuid.UUID(str((await user_factory())["id"]))
    tavily = _tavily_client()
    claude = AsyncMock(side_effect=AssertionError("Claude was called on a refunded charge"))

    with (
        claude_call_tracker.track_request(),
        patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=tavily),
        patch.object(claude_service, "create_with_backoff", claude),
    ):
        charge = await ai_quota_service.reserve(user_id, AiCallKind.COMPANY_RESEARCH)
        # Installed after the reservation, which reads the ledger too.
        parked = _ParkFirstLedgerRead()
        monkeypatch.setattr(real_spend_ledger, "spent_micro_usd", parked)
        first = asyncio.create_task(first_call(user_id, charge))
        await parked.read_done.wait()

        await _spend(_CEILING_MICRO)
        with pytest.raises(AiQuotaExceeded):
            await search_company_overview("Acme", budget=charge, user_id=user_id, context_id=None)
        assert charge.refund_state.refunded

        parked.resume.set()
        with pytest.raises(AiQuotaExceeded) as refused:
            await first

    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    tavily.post.assert_not_called()
    claude.assert_not_awaited()
    # Nothing was spent beyond what was recorded, and the charge was handed back exactly once.
    assert await get_daily_usage(db, bucket=REAL_SPEND_BUCKET, today=utc_today()) == _CEILING_MICRO
    assert await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=utc_today()) == 0


async def test_a_refund_while_the_ceiling_checks_session_closes_still_refuses_the_call(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The first check is parked on its session's exit (the commit and close await), not on the read: the
    re-check must come after the session block, not inside it."""
    user_id = uuid.UUID(str((await user_factory())["id"]))
    tavily = _tavily_client()
    real_unit_of_work = ai_quota_service.unit_of_work
    exiting = asyncio.Event()
    resume = asyncio.Event()
    opened = 0

    @contextlib.asynccontextmanager
    async def first_parked_on_exit() -> AsyncIterator[AsyncSession]:
        nonlocal opened
        opened += 1
        mine = opened
        async with real_unit_of_work() as session:
            yield session
        if mine == 1:
            exiting.set()
            await resume.wait()

    with (
        claude_call_tracker.track_request(),
        patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=tavily),
    ):
        charge = await ai_quota_service.reserve(user_id, AiCallKind.COMPANY_RESEARCH)
        monkeypatch.setattr(ai_quota_service, "unit_of_work", first_parked_on_exit)
        first = asyncio.create_task(_search(user_id, charge))
        await exiting.wait()

        await _spend(_CEILING_MICRO)
        with pytest.raises(AiQuotaExceeded):
            await search_company_overview("Acme", budget=charge, user_id=user_id, context_id=None)
        assert charge.refund_state.refunded

        resume.set()
        with pytest.raises(AiQuotaExceeded):
            await first

    tavily.post.assert_not_called()
    assert await get_daily_usage(db, bucket=GLOBAL_BUCKET, today=utc_today()) == 0
