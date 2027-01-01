"""Every route a signed-out caller reaches is rate limited, or exempt here with a reason.

The walk is ``platform_shared.testing.anonymous_routes``; each limit it finds on
a route this suite added is checked to refuse a spent network with 429.
"""
from __future__ import annotations

from typing import Any

import pytest
from httpx import AsyncClient
from platform_shared.testing.anonymous_route_probe import anonymous_route_probe_problems
from platform_shared.testing.anonymous_routes import anonymous_route_problems, route_verdict
from platform_shared.testing.client_request import client_request
from platform_shared.testing.login_refusal_not_driven import login_routes_not_driven
from platform_shared.testing.route_limit_assertions import assert_route_refused_past_budget

from app.core import rate_limit
from app.main import app

_EXEMPT = {
    "GET /version": "the deployed commit and boot time, constants; the deploy workflow polls it",
}


def test_every_anonymous_route_is_rate_limited() -> None:
    assert anonymous_route_problems(app, exempt=_EXEMPT) == []


async def test_every_anonymous_route_limits_its_network_first_and_refuses_with_429() -> None:
    assert await anonymous_route_probe_problems(
        app,
        exempt=_EXEMPT,
        not_probed={},
        refusal_not_driven=login_routes_not_driven(app),
    ) == []


@pytest.mark.parametrize("name", ["GET /users/me", "POST /auth/jwt/logout"])
def test_routes_that_need_a_user_read_as_signed_in(name: str) -> None:
    assert route_verdict(app, name).signed_in


_ID = "00000000-0000-4000-8000-000000000001"

# (method, path, the limiter's name in app.core.rate_limit, request keyword arguments)
_LIMITED: list[tuple[str, str, str, dict[str, Any]]] = [
    ("GET", "/health", "health_limiter", {}),
    ("POST", "/auth/forgot-password", "password_reset_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/reset-password", "password_reset_submit_limiter", {"json": {"token": "x", "password": "Password-123!"}}),
    ("POST", "/auth/request-verify-token", "email_verify_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/verify", "email_verify_limiter", {"json": {"token": "x"}}),
    ("GET", "/public/menu", "public_read_limiter", {}),
    ("GET", "/public/drops/current", "public_read_limiter", {}),
    ("GET", f"/public/orders/{_ID}", "public_read_limiter", {}),
]


@pytest.mark.parametrize(
    ("method", "path", "limiter", "request_args"), _LIMITED, ids=[f"{m} {p}" for m, p, _, _ in _LIMITED],
)
async def test_each_newly_limited_route_refuses_past_its_budget(
    client: AsyncClient, method: str, path: str, limiter: str, request_args: dict[str, Any],
) -> None:
    await assert_route_refused_past_budget(client, method, path, getattr(rate_limit, limiter), **request_args)


async def test_the_containers_own_healthcheck_is_not_refused_for_outside_traffic(client: AsyncClient) -> None:
    """The container polls /health from loopback with no forwarded address: a key outside traffic never spends."""
    outside = client_request(forwarded_for="2001:db8:f2::1")
    for _ in range(rate_limit.health_limiter.max_attempts):
        rate_limit.health_limiter.check(outside)
    assert (await client.get("/health", headers={"X-Forwarded-For": "2001:db8:f2::1"})).status_code == 429
    assert (await client.get("/health")).status_code != 429
