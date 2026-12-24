"""A WARNING when a signed-out route's per-network limit refuses a request, at most one per route and budget a while.

So a budget that turns out too small for real traffic (a webhook provider's servers,
Discord's proxy, a calendar service fetching feeds) shows in the logs instead of
failing quietly.
"""
import logging
from typing import Protocol

from fastapi import Request

from platform_shared.core.client_network import client_network_key
from platform_shared.core.limit_refusal_log_constants import LIMIT_REFUSAL_LOG_INTERVAL_SECONDS
from platform_shared.core.log_throttle import LogThrottle

logger = logging.getLogger(__name__)

refusal_log = LogThrottle(LIMIT_REFUSAL_LOG_INTERVAL_SECONDS)


class _TwoTierLimiter(Protocol):
    def wide_network_is_full(self, request: Request) -> bool: ...


def reset_refusal_logs() -> None:
    """Forget what was logged, so the next refusal logs at once. For tests."""
    refusal_log.reset()


def log_limit_refusal(limiter: _TwoTierLimiter, request: Request, route: str) -> None:
    """Log that ``route``'s limit refused ``request``: the first per route and budget at once, then one line per interval."""
    tier = "/48" if limiter.wide_network_is_full(request) else "/64"
    suppressed = refusal_log.suppressed_to_report(route, tier)
    if suppressed is not None:
        logger.warning(
            "%s refused by its rate limit (%s budget full): network=%s; %d more refused since the last line",
            route,
            tier,
            client_network_key(request),
            suppressed,
        )
