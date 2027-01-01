"""Assert a route answers 429 once its limiter's budget is spent, and only for that network."""
from __future__ import annotations

from typing import Any

import httpx

from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.testing.client_request import client_request

# Three IPv6 networks in different /48s, so neither tier of one is the other's.
_FRESH = "2001:db8:f1::1"
_SPENT = "2001:db8:f2::1"
_OTHER = "2001:db8:f3::1"


def _spend(limiter: ClientNetworkLimiter, forwarded_for: str) -> None:
    request = client_request(forwarded_for=forwarded_for)
    for _ in range(limiter.max_attempts):
        limiter.check(request)


async def assert_route_refused_past_budget(
    client: httpx.AsyncClient,
    method: str,
    path: str,
    limiter: ClientNetworkLimiter,
    **request: Any,
) -> None:
    """One request from a fresh network gets through, a network that spent the budget gets 429.

    "Gets through" means any answer but 429 (the route may 404 an unknown id); a
    network that spent nothing is still served after another is refused.
    ``request`` is passed to ``client.request`` (``json=``, ``params=``...).
    """
    headers = request.pop("headers", {})

    async def send(forwarded_for: str) -> httpx.Response:
        return await client.request(method, path, headers={**headers, "X-Forwarded-For": forwarded_for}, **request)

    first = await send(_FRESH)
    assert first.status_code != 429, f"{method} {path}: a first request was refused"

    _spend(limiter, _SPENT)
    refused = await send(_SPENT)
    assert refused.status_code == 429, f"{method} {path}: {refused.status_code} after the budget was spent"

    other = await send(_OTHER)
    assert other.status_code != 429, f"{method} {path}: another network was refused too"
