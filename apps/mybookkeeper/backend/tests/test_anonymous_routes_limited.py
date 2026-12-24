"""Every route a signed-out caller reaches is rate limited, or exempt here with a reason.

The walk is ``platform_shared.testing.anonymous_routes``; each limit it finds on
a route this suite added is checked to refuse a spent network with 429.
"""
from __future__ import annotations

from collections.abc import AsyncIterator
from typing import Any

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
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


@pytest.mark.parametrize(
    "name", ["GET /users/me", "POST /auth/jwt/logout", "GET /calendar/events", "POST /signed-leases/{lease_id}/email-tenant"],
)
def test_routes_that_need_a_user_read_as_signed_in(name: str) -> None:
    assert route_verdict(app, name).signed_in


def test_error_reports_take_an_optional_user_so_read_as_anonymous() -> None:
    verdict = route_verdict(app, "POST /errors")
    assert not verdict.signed_in
    assert verdict.limited


@pytest_asyncio.fixture
async def client() -> AsyncIterator[AsyncClient]:
    """The app with no database tables behind it: a request the limit lets through may fail
    in the route (500), which is not a 429, and that is all these tests ask of it."""
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False), base_url="http://test") as ac:
        yield ac


_TOKEN = "unknown-token-0000000000000000"

# (method, path, the limiter's name in app.core.rate_limit, request keyword arguments)
_LIMITED: list[tuple[str, str, str, dict[str, Any]]] = [
    ("POST", "/auth/request-verify-token", "email_verify_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/verify", "email_verify_limiter", {"json": {"token": "x"}}),
    ("GET", f"/organizations/invites/{_TOKEN}/info", "invite_info_limiter", {}),
    ("GET", f"/public/welcome-manuals/{_TOKEN}", "welcome_manual_gate_limiter", {}),
    ("GET", "/listings/public/no-such-listing", "public_listing_limiter", {}),
    ("GET", f"/calendar/{_TOKEN}.ics", "calendar_feed_limiter", {}),
    ("GET", "/integrations/gmail/callback", "gmail_callback_limiter", {"params": {"state": "x", "error": "access_denied"}}),
]


@pytest.mark.parametrize(
    ("method", "path", "limiter", "request_args"), _LIMITED, ids=[f"{m} {p}" for m, p, _, _ in _LIMITED],
)
async def test_each_newly_limited_route_refuses_past_its_budget(
    client: AsyncClient, method: str, path: str, limiter: str, request_args: dict[str, Any],
) -> None:
    await assert_route_refused_past_budget(client, method, path, getattr(rate_limit, limiter), **request_args)
