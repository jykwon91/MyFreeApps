"""Tavily search spend, counted where Claude spend is: the same budget, ceiling and ledger.

``metered_search`` wraps one search request:

* before it is sent, the budget must cover a ``tavily_search`` call (``check_budget``: a
  company research charge does) and today's real spend must be under the caller's share of the
  ceiling (``refuse_past_real_ceiling``); either refusal raises and nothing is sent, as on the
  Claude path;
* from the moment the request is sent the search is counted, whatever happens: a failure, a
  cancelled request and an unreadable reply are billed at the estimate (``TavilySearchMeter``); only
  an answer that proves Tavily refused the request first (``TAVILY_UNBILLED_STATUS_CODES``) or a
  connection that never opened counts nothing;
* a counted search writes an ``extraction_logs`` row (context ``tavily_search``, so the daily
  reconciliation sees it by type) and adds its cost to ``REAL_SPEND_BUCKET``; every sent search is
  noted on the request's call tracker before it is sent, so its charge is not refunded while it is in
  flight, and stays spent when it ends billed or with billing unknown; a search that ends unbilled
  releases the note, so the route's refund works as if it had not been sent.
"""
from __future__ import annotations

import asyncio
import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from decimal import Decimal

import anyio
import httpx
from platform_shared.core.storable_exception_text import storable_exception_text

from app.core.ai_quota_constants import TAVILY_CONTEXT_TYPE
from app.core.tavily_pricing_constants import TAVILY_UNBILLED_STATUS_CODES, TAVILY_USD_PER_CREDIT
from app.db.session import AsyncSessionLocal
from app.repositories.system import extraction_log_repository
from app.services.ai_usage import ai_quota_service, claude_call_tracker, real_spend_ledger
from app.services.ai_usage.ai_budget import AiBudget
from app.services.ai_usage.ai_budget_check import check_budget
from app.services.ai_usage.tavily_search_meter import TavilySearchMeter

logger = logging.getLogger(__name__)

_MODEL_LABEL = "tavily-search-advanced"
_NEVER_SENT = (httpx.ConnectError, httpx.ConnectTimeout)
_pending_counts: set[asyncio.Task[None]] = set()


def search_cost_usd(credits: Decimal) -> Decimal:
    return credits * TAVILY_USD_PER_CREDIT


def _refused_before_searching(exc: BaseException) -> bool:
    """True when ``exc`` proves Tavily did no search: it refused the request, or never received it."""
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code in TAVILY_UNBILLED_STATUS_CODES
    return isinstance(exc, _NEVER_SENT)


@asynccontextmanager
async def metered_search(
    budget: AiBudget, *, user_id: uuid.UUID, context_id: uuid.UUID | None,
) -> AsyncIterator[TavilySearchMeter]:
    """Authorise one Tavily search, then count it however it ends. See the module docstring.

    Raises:
        AiBudgetRefused: ``budget`` does not cover this call; nothing was sent.
        AiQuotaExceeded: real spend has reached the ceiling; nothing was sent.
    """
    check_budget(budget, user_id=user_id, context_type=TAVILY_CONTEXT_TYPE)
    await ai_quota_service.refuse_past_real_ceiling(budget)
    meter = TavilySearchMeter(user_id=user_id, context_id=context_id)
    # Noted before the send, as on the Claude path: from here the charge is spent, so another search's
    # ceiling check (which hands back a charge no call has spent) cannot refund it while this one is in flight.
    call = claude_call_tracker.note_claude_call(TAVILY_CONTEXT_TYPE)
    started_at = time.monotonic()
    try:
        yield meter
    except BaseException as exc:
        if _refused_before_searching(exc):
            meter.unbilled()
            # Nothing was spent (and a plan limit of ours is not the user's loss): the charge is refundable again.
            claude_call_tracker.release_claude_call(call)
        meter.error = storable_exception_text(exc)[:500]
        raise
    finally:
        duration_ms = int((time.monotonic() - started_at) * 1000)
        await _count_despite_cancellation(meter, duration_ms=duration_ms)


async def _count_despite_cancellation(meter: TavilySearchMeter, *, duration_ms: int) -> None:
    """Count the search as a task of its own that a cancellation of the caller cannot kill.

    A client that disconnects cancels the request, and the search was sent and is billed anyway. The
    anyio scope is shielded from anyio's cancellation, but ``asyncio.gather`` cancels its children
    with a native ``Task.cancel()``, which only ``asyncio.shield`` on a separate task survives. The
    task is kept in ``_pending_counts`` so it is not garbage collected before it finishes.
    """
    task = asyncio.create_task(_count(meter, duration_ms=duration_ms))
    _pending_counts.add(task)
    task.add_done_callback(_pending_counts.discard)
    with anyio.CancelScope(shield=True):
        try:
            await asyncio.shield(task)
        except asyncio.CancelledError:
            # The count goes on without a caller to see it fail; a failed write must not vanish.
            task.add_done_callback(_log_detached_failure)
            raise


def _log_detached_failure(task: asyncio.Task[None]) -> None:
    if not task.cancelled() and (exc := task.exception()) is not None:
        logger.error("tavily spend write failed after the request was cancelled", exc_info=exc)


async def _count(meter: TavilySearchMeter, *, duration_ms: int) -> None:
    """Write the search's log row and ledger entry; a write failure never replaces the search's own error."""
    if meter.credits <= 0:
        return
    if meter.error is None:
        await _write(meter, duration_ms=duration_ms)
        return
    try:
        await _write(meter, duration_ms=duration_ms)
    except Exception:
        logger.exception("tavily spend write failed while recording a failed search")


async def _write(meter: TavilySearchMeter, *, duration_ms: int) -> None:
    """Log row, then ledger; the ledger is written even when the row is not (the search is billed regardless)."""
    cost = search_cost_usd(meter.credits)
    if meter.error is None and not meter.is_measured:
        logger.warning("tavily spend: credits not reported, counting the estimate credits=%s", meter.credits)
    try:
        async with AsyncSessionLocal() as db:
            await extraction_log_repository.create(
                db,
                user_id=meter.user_id,
                context_type=TAVILY_CONTEXT_TYPE,
                context_id=meter.context_id,
                model=_MODEL_LABEL,
                input_tokens=None,
                output_tokens=None,
                cache_read_tokens=None,
                cache_write_tokens=None,
                cost_usd=float(cost),
                duration_ms=duration_ms,
                status="success" if meter.error is None else "error",
                error_message=meter.error,
                created_at=datetime.now(timezone.utc),
            )
    finally:
        await real_spend_ledger.record(cost)

