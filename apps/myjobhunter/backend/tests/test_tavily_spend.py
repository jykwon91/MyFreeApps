"""Tavily search spend is counted beside Claude's: the ceiling, the real-spend ledger, extraction_logs.

Real Postgres; only the HTTP client is stubbed. Credits are measured when Tavily reports them
(``usage.credits``) and estimated (2, an advanced search) when it does not; a search that was sent
and failed still counts, one Tavily refused before searching does not.
"""
from __future__ import annotations

import asyncio
import logging
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from decimal import Decimal
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import anyio
import httpx
import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import get_daily_usage, try_consume_daily_quota_amount, utc_today
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import (
    AI_CALL_WEIGHTS,
    AI_GLOBAL_QUOTA_CODE,
    AI_RECONCILED_CONTEXT_TYPES,
    MICRO_USD_PER_USD,
    REAL_SPEND_BUCKET,
    TAVILY_CONTEXT_TYPE,
    AiCallKind,
)
from app.core.claude_cost import claude_cost_usd
from app.core.config import settings
from app.core.tavily_pricing_constants import TAVILY_ADVANCED_SEARCH_CREDITS, TAVILY_USD_PER_CREDIT
from app.db.session import unit_of_work
from app.models.system.extraction_log import ExtractionLog
from app.repositories.system import extraction_log_repository
from app.services.ai_usage import (
    ai_quota_service,
    ai_spend_reconciliation,
    claude_call_tracker,
    real_spend_ledger,
    tavily_spend,
)
from app.services.ai_usage.ai_budget_refused import AiBudgetRefused
from app.services.ai_usage.ai_quota_errors import AiQuotaExceeded
from app.services.extraction.claude_service import _MAX_TOKENS, MAX_TEXT_CHARS  # noqa: PLC2701
from app.services.integrations import tavily_service
from app.services.integrations.tavily_service import search_company, search_company_overview
from tests.ai_budget_fixtures import charge_for
from tests.fixture_types import UserFactory

_ESTIMATE_MICRO = round(TAVILY_ADVANCED_SEARCH_CREDITS * TAVILY_USD_PER_CREDIT * MICRO_USD_PER_USD)
_CEILING_USD = 10.0
_SEARCH = {"results": [{"url": "https://glassdoor.com/reviews/acme", "title": "t", "content": "c", "score": 0.9}]}


@pytest.fixture(autouse=True)
async def _empty_counters(monkeypatch: pytest.MonkeyPatch, db: AsyncSession) -> None:
    monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", _CEILING_USD)
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", 0.0)
    await db.execute(delete(DailyUsageCounter))
    await db.commit()


def _response(body: dict[str, Any] | None = None, *, status: int = 200) -> MagicMock:
    response = MagicMock()
    response.status_code = status
    response.json.return_value = _SEARCH if body is None else body
    response.content = b"{}"
    if status >= 400:
        request = httpx.Request("POST", "https://api.tavily.com/search")
        response.raise_for_status.side_effect = httpx.HTTPStatusError(
            "failed", request=request, response=httpx.Response(status, request=request),
        )
    return response


def _client(outcome: Any) -> MagicMock:
    """An ``httpx.AsyncClient`` whose ``post`` returns, or raises, ``outcome``."""
    client = AsyncMock()
    client.post = AsyncMock(side_effect=outcome) if isinstance(outcome, BaseException) else AsyncMock(return_value=outcome)
    client.__aenter__ = AsyncMock(return_value=client)
    client.__aexit__ = AsyncMock(return_value=False)
    return client


def _patched(client: MagicMock) -> Any:
    return patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=client)


async def _paid(user_factory: UserFactory) -> dict[str, Any]:
    user_id = uuid.UUID(str((await user_factory())["id"]))
    return {
        "budget": charge_for(user_id, AiCallKind.COMPANY_RESEARCH), "user_id": user_id, "context_id": uuid.uuid4(),
    }


async def _real(db: AsyncSession) -> int:
    return await get_daily_usage(db, bucket=REAL_SPEND_BUCKET, today=utc_today())


async def _rows(db: AsyncSession) -> list[ExtractionLog]:
    db.expire_all()
    return list((await db.execute(select(ExtractionLog).where(ExtractionLog.context_type == TAVILY_CONTEXT_TYPE))).scalars())


async def _spend(micro_usd: int) -> None:
    async with unit_of_work() as db:
        await try_consume_daily_quota_amount(
            db, bucket=REAL_SPEND_BUCKET, cap=2**31 - 1, amount=micro_usd, day=utc_today(),
        )


def test_the_price_is_credits_times_the_documented_rate() -> None:
    assert TAVILY_ADVANCED_SEARCH_CREDITS == 2
    assert TAVILY_USD_PER_CREDIT == Decimal("0.008")
    assert _ESTIMATE_MICRO == 16_000


async def test_reported_credits_are_counted_not_the_estimate(db: AsyncSession, user_factory: UserFactory) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(_response({**_SEARCH, "usage": {"credits": 3}}))) as factory:
        results = await search_company("Acme", **paid)

    assert [r["url"] for r in results] == ["https://glassdoor.com/reviews/acme"]
    assert await _real(db) == 24_000
    [row] = await _rows(db)
    assert (row.status, float(row.cost_usd), row.user_id, row.context_id) == (
        "success", 0.024, paid["user_id"], paid["context_id"],
    )
    # include_usage is what makes Tavily report the credits.
    assert factory.return_value.post.call_args.kwargs["json"]["include_usage"] is True


async def test_a_reply_without_usage_counts_the_two_credit_estimate(
    db: AsyncSession, user_factory: UserFactory, caplog: pytest.LogCaptureFixture,
) -> None:
    paid = await _paid(user_factory)
    with caplog.at_level(logging.WARNING), _patched(_client(_response())):
        await search_company_overview("Acme", **paid)

    assert await _real(db) == _ESTIMATE_MICRO
    [row] = await _rows(db)
    assert float(row.cost_usd) == 0.016
    assert "credits not reported" in caplog.text


@pytest.mark.parametrize(
    "usage",
    [
        None, {}, {"credits": None}, {"credits": "many"}, {"credits": True}, {"credits": -1}, "x",
        {"credits": float("nan")}, {"credits": float("inf")}, {"credits": 1e400}, {"credits": "NaN"},
        {"credits": "Infinity"}, {"credits": "-Infinity"},
    ],
)
async def test_an_unreadable_usage_block_falls_back_to_the_estimate(
    db: AsyncSession, user_factory: UserFactory, usage: Any,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(_response({**_SEARCH, "usage": usage}))):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO


@pytest.mark.parametrize("status", [500, 502, 503])
async def test_a_server_error_after_the_request_was_sent_still_counts(
    db: AsyncSession, user_factory: UserFactory, status: int,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(_response(status=status))), pytest.raises(httpx.HTTPStatusError):
        await search_company("Acme", **paid)

    assert await _real(db) == _ESTIMATE_MICRO
    [row] = await _rows(db)
    assert row.status == "error" and float(row.cost_usd) == 0.016 and "failed" in (row.error_message or "")


@pytest.mark.parametrize(
    "failure",
    [httpx.ReadTimeout("slow"), httpx.WriteTimeout("slow"), httpx.ReadError("cut")],
)
async def test_a_timeout_or_dropped_connection_may_have_been_billed_so_it_counts(
    db: AsyncSession, user_factory: UserFactory, failure: httpx.HTTPError,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(failure)), pytest.raises(type(failure)):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO


async def test_a_body_that_cannot_be_read_still_counts(db: AsyncSession, user_factory: UserFactory) -> None:
    paid = await _paid(user_factory)
    response = _response()
    response.json.side_effect = ValueError("not json")
    with _patched(_client(response)), pytest.raises(tavily_service.TavilyInvalidResponseError):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO


async def test_a_cancelled_search_still_counts(db: AsyncSession, user_factory: UserFactory) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(asyncio.CancelledError())), pytest.raises(asyncio.CancelledError):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO
    assert len(await _rows(db)) == 1


async def test_a_search_cancelled_by_its_request_scope_is_counted_despite_the_cancellation(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """Starlette cancels a disconnected client's request through an anyio scope, which also cancels
    every await in the unwinding code unless the write is shielded."""
    paid = await _paid(user_factory)

    async def post_then_cancel(*_args: Any, **_kwargs: Any) -> MagicMock:
        scope.cancel()
        await anyio.sleep(0)
        raise AssertionError("the scope's cancellation was not delivered")

    client = _client(_response())
    client.post = AsyncMock(side_effect=post_then_cancel)
    with anyio.CancelScope() as scope, _patched(client):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO
    assert len(await _rows(db)) == 1


@pytest.mark.parametrize("status", [400, 401, 422, 429, 432, 433, 434])
async def test_a_request_tavily_refused_before_searching_counts_nothing(
    db: AsyncSession, user_factory: UserFactory, status: int,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(_response(status=status))), pytest.raises(httpx.HTTPStatusError):
        await search_company("Acme", **paid)
    assert await _real(db) == 0
    assert await _rows(db) == []


@pytest.mark.parametrize("failure", [httpx.ConnectError("refused"), httpx.ConnectTimeout("no route")])
async def test_a_connection_that_never_opened_counts_nothing(
    db: AsyncSession, user_factory: UserFactory, failure: httpx.HTTPError,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(failure)), pytest.raises(type(failure)):
        await search_company("Acme", **paid)
    assert await _real(db) == 0
    assert await _rows(db) == []


async def test_a_counted_search_is_still_counted_when_its_log_row_cannot_be_written(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """The user row is gone (deleted while it ran): the foreign key refuses the log row, the money is spent."""
    paid = {**await _paid(user_factory), "user_id": uuid.uuid4()}
    paid["budget"] = charge_for(paid["user_id"], AiCallKind.COMPANY_RESEARCH)
    with _patched(_client(_response())), pytest.raises(IntegrityError):
        await search_company("Acme", **paid)
    assert await _real(db) == _ESTIMATE_MICRO


async def test_the_dev_stub_and_a_missing_key_send_and_count_nothing(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    paid = await _paid(user_factory)
    monkeypatch.setattr(settings, "tavily_api_key", "")
    monkeypatch.setattr(settings, "environment", "development")
    with _patched(_client(_response())) as factory:
        await search_company("Acme", **paid)
        await search_company_overview("Acme", **paid)
    factory.return_value.post.assert_not_called()
    assert await _real(db) == 0


# --- the ceiling -----------------------------------------------------------------------------


async def test_a_search_is_refused_at_the_ceiling_and_nothing_is_sent(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    paid = await _paid(user_factory)
    await _spend(round(_CEILING_USD * MICRO_USD_PER_USD))
    with _patched(_client(_response())) as factory, pytest.raises(AiQuotaExceeded) as refused:
        await search_company("Acme", **paid)

    assert refused.value.code == AI_GLOBAL_QUOTA_CODE
    factory.return_value.post.assert_not_called()
    assert await _rows(db) == []


async def test_a_search_is_refused_when_ai_is_switched_off(user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    paid = await _paid(user_factory)
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 0.0)
    with _patched(_client(_response())) as factory, pytest.raises(AiBudgetRefused):
        await search_company("Acme", **paid)
    factory.return_value.post.assert_not_called()


async def test_a_budget_for_another_kind_or_user_pays_for_no_search(
    user_factory: UserFactory, db: AsyncSession,
) -> None:
    paid = await _paid(user_factory)
    other = {"id": uuid.UUID(str((await user_factory())["id"]))}
    wrong_kind = {**paid, "budget": charge_for(paid["user_id"], AiCallKind.ANALYZE)}
    wrong_user = {**paid, "budget": charge_for(other["id"], AiCallKind.COMPANY_RESEARCH)}
    for refused in (wrong_kind, wrong_user):
        with _patched(_client(_response())) as factory, pytest.raises(AiBudgetRefused):
            await search_company("Acme", **refused)
        factory.return_value.post.assert_not_called()
    assert await _real(db) == 0


async def test_searches_made_together_are_all_counted_and_the_next_one_is_refused(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Six searches pass the ceiling check together (it is checked before each is sent, so the overshoot
    is bounded by the searches in flight); every one is counted exactly once, and the next is refused."""
    paid = await _paid(user_factory)
    searches = 6
    monkeypatch.setattr(settings, "ai_global_daily_spend_usd", 2.5 * _ESTIMATE_MICRO / MICRO_USD_PER_USD)
    gate = asyncio.Event()
    waiting = 0

    async def slow_post(*_args: Any, **_kwargs: Any) -> MagicMock:
        nonlocal waiting
        waiting += 1
        if waiting == searches:
            gate.set()
        await gate.wait()
        return _response()

    client = _client(_response())
    client.post = AsyncMock(side_effect=slow_post)
    with _patched(client):
        await asyncio.gather(*(search_company(f"Acme {i}", **paid) for i in range(searches)))
        assert await _real(db) == searches * _ESTIMATE_MICRO
        assert len(await _rows(db)) == searches
        with pytest.raises(AiQuotaExceeded):
            await search_company("Acme", **paid)


async def test_failing_searches_made_together_are_each_counted(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    paid = await _paid(user_factory)
    with _patched(_client(_response(status=503))):
        outcomes = await asyncio.gather(
            *(search_company(f"Acme {i}", **paid) for i in range(5)), return_exceptions=True,
        )
    assert all(isinstance(o, httpx.HTTPStatusError) for o in outcomes)
    assert await _real(db) == 5 * _ESTIMATE_MICRO


# --- refunds and the estimate --------------------------------------------------------------


async def test_a_charge_is_not_refunded_after_a_search_was_billed(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        with _patched(_client(_response(status=503))), pytest.raises(httpx.HTTPStatusError):
            await search_company("Acme", budget=charge, user_id=user["id"], context_id=None)
        before = await get_daily_usage(db, bucket="mjh:ai:global", today=utc_today())
        await ai_quota_service.refund(charge)
    assert await get_daily_usage(db, bucket="mjh:ai:global", today=utc_today()) == before


@pytest.mark.parametrize("status", [400, 401, 422, 429, 432, 433, 434])
async def test_a_charge_is_refunded_when_tavily_refused_the_request_unbilled(
    db: AsyncSession, user_factory: UserFactory, status: int,
) -> None:
    """A plan limit of ours (432/433) or a refused request is no loss to the user: nothing was spent."""
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        with _patched(_client(_response(status=status))), pytest.raises(httpx.HTTPStatusError):
            await search_company("Acme", budget=charge, user_id=user["id"], context_id=None)
        await ai_quota_service.refund(charge)
    assert charge.refund_state.refunded
    assert await get_daily_usage(db, bucket="mjh:ai:global", today=utc_today()) == 0


@pytest.mark.parametrize("failure", [httpx.ConnectError("refused"), httpx.ConnectTimeout("no route")])
async def test_a_charge_is_refunded_when_the_connection_never_opened(
    db: AsyncSession, user_factory: UserFactory, failure: httpx.HTTPError,
) -> None:
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        with _patched(_client(failure)), pytest.raises(type(failure)):
            await search_company("Acme", budget=charge, user_id=user["id"], context_id=None)
        await ai_quota_service.refund(charge)
    assert charge.refund_state.refunded


@pytest.mark.parametrize(
    "outcome",
    [_response(status=503), httpx.ReadTimeout("slow"), httpx.ReadError("cut")],
    ids=["5xx", "timeout", "dropped"],
)
async def test_a_charge_is_kept_when_the_search_ends_billed_or_billing_is_unknown(
    db: AsyncSession, user_factory: UserFactory, outcome: Any,
) -> None:
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    with claude_call_tracker.track_request():
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        with _patched(_client(outcome)), pytest.raises((httpx.HTTPStatusError, httpx.HTTPError)):
            await search_company("Acme", budget=charge, user_id=user["id"], context_id=None)
        await ai_quota_service.refund(charge)
    assert not charge.refund_state.refunded
    assert await get_daily_usage(db, bucket="mjh:ai:global", today=utc_today()) > 0


async def test_a_second_searchs_ceiling_check_cannot_refund_the_charge_of_one_in_flight(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """Real spend crosses the ceiling between the two searches' checks: the second is refused, and the
    first (already sent, about to be billed) keeps the charge it runs under."""
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    sent = asyncio.Event()
    release = asyncio.Event()

    async def parked(*_args: Any, **_kwargs: Any) -> MagicMock:
        sent.set()
        await release.wait()
        return _response()

    client = _client(_response())
    client.post = AsyncMock(side_effect=parked)
    with claude_call_tracker.track_request(), _patched(client):
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        first = asyncio.create_task(search_company("Acme", budget=charge, user_id=user["id"], context_id=None))
        await sent.wait()
        await _spend(round(_CEILING_USD * MICRO_USD_PER_USD))
        with pytest.raises(AiQuotaExceeded):
            await search_company_overview("Acme", budget=charge, user_id=user["id"], context_id=None)
        assert not charge.refund_state.refunded
        release.set()
        await first
    assert await _real(db) == round(_CEILING_USD * MICRO_USD_PER_USD) + _ESTIMATE_MICRO


async def test_an_in_flight_search_that_ends_unbilled_hands_the_charge_back(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """While it is in flight another path's refund is refused; once Tavily refuses it unbilled, a refund works."""
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    sent = asyncio.Event()
    release = asyncio.Event()

    async def parked_then_refused(*_args: Any, **_kwargs: Any) -> MagicMock:
        sent.set()
        await release.wait()
        return _response(status=432)

    client = _client(_response())
    client.post = AsyncMock(side_effect=parked_then_refused)
    with claude_call_tracker.track_request(), _patched(client):
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        first = asyncio.create_task(search_company("Acme", budget=charge, user_id=user["id"], context_id=None))
        await sent.wait()
        await ai_quota_service.refund(charge)
        assert not charge.refund_state.refunded
        release.set()
        with pytest.raises(httpx.HTTPStatusError):
            await first
        await ai_quota_service.refund(charge)
    assert charge.refund_state.refunded
    assert await get_daily_usage(db, bucket="mjh:ai:global", today=utc_today()) == 0


async def test_releasing_a_search_frees_only_its_own_note(
    db: AsyncSession, user_factory: UserFactory,
) -> None:
    """Two searches end unbilled while a Claude call made meanwhile is still noted: the charge stays spent."""
    user = {"id": uuid.UUID(str((await user_factory())["id"]))}
    sent = 0
    both_sent = asyncio.Event()
    release = asyncio.Event()

    async def parked_then_refused(*_args: Any, **_kwargs: Any) -> MagicMock:
        nonlocal sent
        sent += 1
        if sent == 2:
            both_sent.set()
        await release.wait()
        return _response(status=432)

    client = _client(_response())
    client.post = AsyncMock(side_effect=parked_then_refused)
    with claude_call_tracker.track_request() as tracker, _patched(client):
        charge = await ai_quota_service.reserve(user["id"], AiCallKind.COMPANY_RESEARCH)
        searches = asyncio.gather(
            search_company("Acme", budget=charge, user_id=user["id"], context_id=None),
            search_company_overview("Acme", budget=charge, user_id=user["id"], context_id=None),
            return_exceptions=True,
        )
        await both_sent.wait()
        claude_call_tracker.note_claude_call("company_research")
        release.set()
        outcomes = await searches
        assert all(isinstance(o, httpx.HTTPStatusError) for o in outcomes)
        assert tracker.released == {0, 1}
        await ai_quota_service.refund(charge)
    assert not charge.refund_state.refunded


async def test_a_failed_write_after_the_request_was_cancelled_is_still_logged(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    """A search that succeeded is being counted when its request is cancelled and the ledger write fails:
    nobody awaits the count any more, so its failure is logged at ERROR rather than lost."""
    paid = await _paid(user_factory)
    writing = asyncio.Event()

    async def failing_record(_cost: Decimal) -> None:
        writing.set()
        await asyncio.sleep(0.05)  # long enough for the cancellation to land while the write is in flight
        raise RuntimeError("ledger down")

    monkeypatch.setattr(real_spend_ledger, "record", failing_record)
    with _patched(_client(_response())), caplog.at_level(logging.ERROR, logger=tavily_spend.logger.name):
        task = asyncio.create_task(search_company("Acme", **paid))
        await writing.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        while tavily_spend._pending_counts:  # noqa: SLF001
            await asyncio.gather(*list(tavily_spend._pending_counts), return_exceptions=True)
        await asyncio.sleep(0)  # the task's done callbacks run on the next loop turn

    [record] = [r for r in caplog.records if "write failed after the request was cancelled" in r.getMessage()]
    assert record.exc_info is not None and "ledger down" in str(record.exc_info[1])


def test_a_company_research_estimate_holds_both_searches_and_a_claude_call() -> None:
    """The reservation (weight x unit cost) is what the ceiling holds before anything runs."""
    reserved = AI_CALL_WEIGHTS[AiCallKind.COMPANY_RESEARCH] * settings.ai_estimated_cost_usd_per_unit
    searches = float(2 * TAVILY_ADVANCED_SEARCH_CREDITS * TAVILY_USD_PER_CREDIT)
    # The worst Claude call: the longest input the service sends (a pessimistic 3 characters a token)
    # and a reply that fills the model's output limit.
    worst = anthropic.types.Usage(input_tokens=MAX_TEXT_CHARS // 3, output_tokens=_MAX_TOKENS)
    assert searches + float(claude_cost_usd(worst)) <= reserved


# --- the reconciliation -------------------------------------------------------------------


async def test_the_reconciliation_counts_searches_by_type_without_flagging_them(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    assert TAVILY_CONTEXT_TYPE in AI_RECONCILED_CONTEXT_TYPES
    user = await user_factory()
    today = utc_today()
    yesterday = today - timedelta(days=1)
    await extraction_log_repository.create(
        db, user_id=user["id"], context_type=TAVILY_CONTEXT_TYPE, context_id=None, model="tavily-search-advanced",
        input_tokens=None, output_tokens=None, cache_read_tokens=None, cache_write_tokens=None, cost_usd=0.016,
        duration_ms=1, status="success", error_message=None,
        created_at=datetime(yesterday.year, yesterday.month, yesterday.day, 12, tzinfo=timezone.utc),
    )
    async with unit_of_work() as session:
        await try_consume_daily_quota_amount(
            session, bucket=REAL_SPEND_BUCKET, cap=10**9, amount=_ESTIMATE_MICRO, day=yesterday,
        )
        await try_consume_daily_quota_amount(
            session, bucket="mjh:ai:global", cap=10**9, amount=300_000, day=yesterday,
        )
    monkeypatch.setattr(ai_spend_reconciliation, "_checked_for", None)
    with caplog.at_level(logging.INFO, logger=ai_spend_reconciliation.logger.name):
        await ai_spend_reconciliation.log_previous_day_once(today)

    [record] = [r for r in caplog.records if "reconciliation day=" in r.getMessage()]
    assert record.levelno == logging.INFO
    assert "tavily_search" in record.getMessage()
    assert "real_usd=0.02 ledger_usd=0.02" in record.getMessage()
    assert "unreconciled=" in record.getMessage()


def _app_files_matching(pattern: str) -> set[str]:
    app_dir = Path(__file__).resolve().parents[1] / "app"
    return {str(p.relative_to(app_dir)) for p in app_dir.rglob("*.py") if re.search(pattern, p.read_text(), re.M)}


def test_only_the_tavily_service_talks_to_tavily() -> None:
    """A second caller would send searches no budget pays for: no other module names the host, reads the
    key (the settings field aside), or imports a Tavily client."""
    assert _app_files_matching(r"api\.tavily\.com") == {"services/integrations/tavily_service.py"}
    assert _app_files_matching(r"tavily_api_key") == {"services/integrations/tavily_service.py", "core/config.py"}
    assert _app_files_matching(r"^\s*(import|from)\s+tavily\b") == set()
