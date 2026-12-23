"""The per-network limit on the provider webhooks (Plaid, Twilio), which says so when it refuses one."""
import logging
import threading
import time
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import HTTPException, Request
from platform_shared.core.client_network import client_network_key
from platform_shared.core.rate_limit import ClientNetworkLimiter

from app.core.provider_webhook_log_constants import PROVIDER_WEBHOOK_REFUSAL_LOG_INTERVAL_SECONDS

logger = logging.getLogger(__name__)

_clock: Callable[[], float] = time.monotonic


@dataclass
class _Refusals:
    logged_at: float
    suppressed: int = 0


_lock = threading.Lock()
_refusals: dict[tuple[str, str], _Refusals] = {}


def _suppressed_to_report(route: str, tier: str) -> int | None:
    """None while this (route, tier)'s last line is recent; else the refusals counted since it (0 the first time)."""
    now = _clock()
    with _lock:
        seen = _refusals.get((route, tier))
        if seen is not None and now - seen.logged_at < PROVIDER_WEBHOOK_REFUSAL_LOG_INTERVAL_SECONDS:
            seen.suppressed += 1
            return None
        suppressed = seen.suppressed if seen else 0
        _refusals[(route, tier)] = _Refusals(logged_at=now)
        return suppressed


def reset_refusal_logs() -> None:
    """Forget what was logged, so the next refusal logs at once. For tests."""
    with _lock:
        _refusals.clear()


def check_provider_webhook_limit(limiter: ClientNetworkLimiter, request: Request, route: str) -> None:
    """``limiter.check(request)``; a refusal is logged at WARNING with the route, so a dropped real webhook shows.

    The first refusal per route and budget logs at once, then at most one line per
    ``PROVIDER_WEBHOOK_REFUSAL_LOG_INTERVAL_SECONDS`` with the number refused since. The 429 is unchanged.
    """
    try:
        limiter.check(request)
    except HTTPException:
        tier = "/48" if limiter.wide_network_is_full(request) else "/64"
        suppressed = _suppressed_to_report(route, tier)
        if suppressed is not None:
            logger.warning(
                "%s refused by its rate limit (%s budget full): network=%s; %d more refused since the last line",
                route,
                tier,
                client_network_key(request),
                suppressed,
            )
        raise
