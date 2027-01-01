"""The per-network limit on provider webhooks (Plaid, Twilio, Ko-fi, Discord), which says so when it refuses one."""
from collections.abc import Awaitable, Callable

from fastapi import HTTPException, Request

from platform_shared.core.limit_refusal_log import log_limit_refusal
from platform_shared.core.rate_limit import ClientNetworkLimiter


def check_provider_webhook_limit(limiter: ClientNetworkLimiter, request: Request, route: str) -> None:
    """``limiter.check(request)``; a refusal is logged at WARNING with the route, so a dropped real webhook shows.

    Logged through ``limit_refusal_log`` (throttled per route and budget). The 429 is unchanged.
    """
    try:
        limiter.check(request)
    except HTTPException:
        log_limit_refusal(limiter, request, route)
        raise


def make_check_provider_webhook_limit(
    limiter: ClientNetworkLimiter, route: str,
) -> Callable[[Request], Awaitable[None]]:
    """``check_provider_webhook_limit`` as a route dependency, so it runs before the endpoint reads the body."""

    async def _check_provider_webhook_limit(request: Request) -> None:
        check_provider_webhook_limit(limiter, request, route)

    return _check_provider_webhook_limit
