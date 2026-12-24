"""Every route a signed-out caller reaches is rate limited, or exempt here with a reason.

The walk is ``platform_shared.testing.anonymous_routes``; each limit it finds on
a route this suite added is checked to refuse a spent network with 429.
"""
from __future__ import annotations

from typing import Any

import pytest
from httpx import AsyncClient
from platform_shared.testing.anonymous_routes import anonymous_route_problems, route_verdict
from platform_shared.testing.route_limit_assertions import assert_route_refused_past_budget

from app.core import rate_limit
from app.main import app

_EXEMPT = {
    "GET /health": "liveness probe for the container and the deploy; reads nothing",
    "GET /version": "the deployed commit and boot time, constants; the deploy workflow polls it",
}


def test_every_anonymous_route_is_rate_limited() -> None:
    assert anonymous_route_problems(app, exempt=_EXEMPT) == []


@pytest.mark.parametrize("name", ["GET /users/me", "POST /auth/jwt/logout"])
def test_routes_that_need_a_user_read_as_signed_in(name: str) -> None:
    assert route_verdict(app, name).signed_in


def test_error_reports_take_an_optional_user_so_read_as_anonymous() -> None:
    verdict = route_verdict(app, "POST /errors")
    assert not verdict.signed_in
    assert verdict.limited


_ID = "00000000-0000-4000-8000-000000000001"

# (method, path, the limiter's name in app.core.rate_limit, request keyword arguments)
_LIMITED: list[tuple[str, str, str, dict[str, Any]]] = [
    ("POST", "/auth/forgot-password", "password_reset_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/reset-password", "password_reset_limiter", {"json": {"token": "x", "password": "Password-123!"}}),
    ("POST", "/auth/request-verify-token", "email_verify_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/verify", "email_verify_limiter", {"json": {"token": "x"}}),
    ("GET", "/recipes", "public_read_limiter", {}),
    ("GET", f"/recipes/{_ID}", "public_read_limiter", {}),
    ("GET", f"/recipes/{_ID}/versions", "public_read_limiter", {}),
    ("GET", f"/recipes/{_ID}/versions/{_ID}", "public_read_limiter", {}),
    ("GET", f"/recipes/{_ID}/versions/{_ID}/diff", "public_read_limiter", {}),
    ("GET", "/discovery/image", "image_proxy_limiter", {"params": {"url": "https://example.com/a.jpg", "sig": "x"}}),
]


@pytest.mark.parametrize(
    ("method", "path", "limiter", "request_args"), _LIMITED, ids=[f"{m} {p}" for m, p, _, _ in _LIMITED],
)
async def test_each_newly_limited_route_refuses_past_its_budget(
    client: AsyncClient, method: str, path: str, limiter: str, request_args: dict[str, Any],
) -> None:
    await assert_route_refused_past_budget(client, method, path, getattr(rate_limit, limiter), **request_args)
