"""The per-network limit on the provider webhooks (Plaid, Twilio), which says so when it refuses one."""
import logging

from fastapi import HTTPException, Request
from platform_shared.core.client_network import client_network_key
from platform_shared.core.rate_limit import ClientNetworkLimiter

logger = logging.getLogger(__name__)


def check_provider_webhook_limit(limiter: ClientNetworkLimiter, request: Request, route: str) -> None:
    """``limiter.check(request)``; a refusal is logged at WARNING with the route, so a dropped real webhook shows.

    The provider's own retries usually cover a refusal, but only a log line tells an operator that
    the limit, not the signature, turned a request away.
    """
    try:
        limiter.check(request)
    except HTTPException:
        logger.warning(
            "%s refused by its rate limit (%s budget full): network=%s",
            route,
            "/48" if limiter.wide_network_is_full(request) else "/64",
            client_network_key(request),
        )
        raise
