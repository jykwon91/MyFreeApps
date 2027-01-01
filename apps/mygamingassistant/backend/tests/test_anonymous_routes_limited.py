"""Every route a signed-out caller reaches is rate limited, or exempt here with a reason.

The walk (``platform_shared.testing.anonymous_routes``) reads each mounting of
the app: full-auth and serve_only, each with and without the Discord bot.
"""
from __future__ import annotations

from collections.abc import AsyncGenerator
from typing import Any

import pytest
import pytest_asyncio
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.testing.anonymous_route_probe import anonymous_route_probe_problems
from platform_shared.testing.anonymous_routes import AnonymousRouteWalk, anonymous_route_problems, route_verdict
from platform_shared.testing.client_error_not_probed import CLIENT_ERRORS_NOT_PROBED
from platform_shared.testing.client_request import client_request
from platform_shared.testing.login_refusal_not_driven import login_routes_not_driven
from platform_shared.testing.route_limit_assertions import assert_route_refused_past_budget

from app.api import discord_interactions
from app.core import rate_limit
from app.core.config import settings
from app.main import create_app

_EXEMPT = {
    "GET /version": "the deployed commit and boot time, constants; the deploy workflow polls it",
    "GET /discord/activity-config": "the Activity's public client id, a constant",
    "GET /wow/sim-export/members": "needs the sim runner's bearer secret (compare_digest), 404 until one is set",
    "GET /wow/sim-export/cache": "needs the sim runner's bearer secret (compare_digest), 404 until one is set",
    "POST /wow/sim-export/results": "needs the sim runner's bearer secret (compare_digest), 404 until one is set",
}

# Routes whose only limit is charged inside the endpoint, each with why it can't be a dependency.
_LIMITED_IN_ENDPOINT = {
    "POST /errors": (
        "the shared client-error router: the budget is per user when the optional sign-in finds one, "
        "else per network, and a report refused for a full table cap must not spend it"
    ),
}


def _app(monkeypatch: pytest.MonkeyPatch, *, serve_only: bool, discord: bool) -> FastAPI:
    # ``create_app`` reads the global settings for the Discord routers; monkeypatch restores them.
    monkeypatch.setattr(settings, "discord_enabled", discord)
    monkeypatch.setattr(settings, "discord_application_id", "1555249458542022666" if discord else "")
    return create_app(settings.model_copy(update={"serve_only": serve_only}))


_MODES = [(False, False), (False, True), (True, False), (True, True)]


def _served(app: FastAPI, listed: dict[str, str] = _EXEMPT) -> dict[str, str]:
    """The entries of ``listed`` for the routes this mounting serves (the rest belong to another mounting)."""
    names = {verdict.name for verdict in AnonymousRouteWalk(app).verdicts()}
    return {name: reason for name, reason in listed.items() if name in names}


@pytest.mark.parametrize("serve_only", [False, True], ids=["full-auth", "serve-only"])
@pytest.mark.parametrize("discord", [False, True], ids=["no-bot", "bot"])
def test_every_anonymous_route_is_rate_limited(
    monkeypatch: pytest.MonkeyPatch, serve_only: bool, discord: bool,
) -> None:
    app = _app(monkeypatch, serve_only=serve_only, discord=discord)
    in_endpoint = _served(app, _LIMITED_IN_ENDPOINT)
    assert anonymous_route_problems(app, exempt=_served(app), limited_in_endpoint=in_endpoint) == []


@pytest.mark.parametrize("serve_only", [False, True], ids=["full-auth", "serve-only"])
@pytest.mark.parametrize("discord", [False, True], ids=["no-bot", "bot"])
async def test_every_anonymous_route_limits_its_network_first_and_refuses_with_429(
    monkeypatch: pytest.MonkeyPatch, serve_only: bool, discord: bool,
) -> None:
    # The paid public routes answer 503 before their limit without these; the probe never reaches Claude or Turnstile.
    monkeypatch.setattr(settings, "anthropic_api_key", "probe-placeholder")
    monkeypatch.setattr(settings, "turnstile_secret_key", "probe-placeholder")
    app = _app(monkeypatch, serve_only=serve_only, discord=discord)
    assert await anonymous_route_probe_problems(
        app,
        exempt=_served(app),
        not_probed=CLIENT_ERRORS_NOT_PROBED,
        refusal_not_driven=login_routes_not_driven(app),
        limited_in_endpoint=_served(app, _LIMITED_IN_ENDPOINT),
    ) == []


def test_every_exemption_names_a_route_some_mounting_serves(monkeypatch: pytest.MonkeyPatch) -> None:
    served: set[str] = set()
    for serve_only, discord in _MODES:
        served |= set(_served(_app(monkeypatch, serve_only=serve_only, discord=discord)))
    assert served == set(_EXEMPT)


@pytest.mark.parametrize("name", ["GET /users/me", "GET /lineups/pending", "POST /auth/jwt/logout"])
def test_routes_that_need_the_operator_read_as_signed_in(monkeypatch: pytest.MonkeyPatch, name: str) -> None:
    assert route_verdict(_app(monkeypatch, serve_only=False, discord=False), name).signed_in


def test_error_reports_take_an_optional_user_so_read_as_anonymous(monkeypatch: pytest.MonkeyPatch) -> None:
    verdict = route_verdict(_app(monkeypatch, serve_only=False, discord=False), "POST /errors")
    assert not verdict.signed_in
    assert verdict.limited


_ID = "00000000-0000-4000-8000-000000000001"

# (method, path, the limiter's name in app.core.rate_limit, request keyword arguments)
_LIMITED: list[tuple[str, str, str, dict[str, Any]]] = [
    ("GET", "/health", "health_limiter", {}),
    ("GET", "/games", "public_read_limiter", {}),
    ("GET", "/games/cs2/maps", "public_read_limiter", {}),
    ("GET", "/games/cs2/maps/mirage", "public_read_limiter", {}),
    ("GET", "/games/cs2/maps/mirage/zone-density", "public_read_limiter", {}),
    ("GET", "/lineups", "public_read_limiter", {}),
    ("GET", f"/lineups/{_ID}", "public_read_limiter", {}),
    ("GET", "/lineup-packages", "public_read_limiter", {}),
    ("GET", f"/lineup-packages/{_ID}", "public_read_limiter", {}),
    ("POST", f"/lineup-packages/{_ID}/pin", "public_read_limiter", {}),
    ("GET", "/wow/map-captures", "public_read_limiter", {}),
    ("GET", "/wow/prices", "public_read_limiter", {}),
    ("GET", "/wow/server-status", "public_read_limiter", {}),
    ("GET", "/wow/server-status/history", "public_read_limiter", {}),
    ("GET", "/wow/feature-requests", "public_read_limiter", {}),
    ("GET", f"/wow/feature-requests/{_ID}", "public_read_limiter", {}),
    ("GET", "/wow/icons/1/inv_misc_questionmark.png", "public_asset_limiter", {}),
    ("GET", "/wow/satellite/1/tile.png", "public_asset_limiter", {}),
    ("POST", "/auth/forgot-password", "password_reset_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/reset-password", "password_reset_submit_limiter", {"json": {"token": "x", "password": "Password-123!"}}),
    ("POST", "/auth/request-verify-token", "email_verify_limiter", {"json": {"email": "nobody@example.com"}}),
    ("POST", "/auth/verify", "email_verify_limiter", {"json": {"token": "x"}}),
]


@pytest.mark.parametrize(
    ("method", "path", "limiter", "request_args"), _LIMITED, ids=[f"{m} {p}" for m, p, _, _ in _LIMITED],
)
async def test_each_newly_limited_route_refuses_past_its_budget(
    client: AsyncClient, method: str, path: str, limiter: str, request_args: dict[str, Any],
) -> None:
    await assert_route_refused_past_budget(client, method, path, getattr(rate_limit, limiter), **request_args)


@pytest_asyncio.fixture
async def bot_client(monkeypatch: pytest.MonkeyPatch) -> AsyncGenerator[AsyncClient, None]:
    """The serve_only app with the Discord bot mounted, as production can run it."""
    bot_app = _app(monkeypatch, serve_only=True, discord=True)
    async with AsyncClient(transport=ASGITransport(app=bot_app), base_url="http://test") as ac:
        yield ac


_BOT_LIMITED: list[tuple[str, str, ClientNetworkLimiter]] = [
    ("GET", "/discord/raid-banners/molten-core.png", rate_limit.public_asset_limiter),
    ("GET", "/discord/raid-icons/tank.png", rate_limit.public_asset_limiter),
    ("POST", "/discord/interactions", discord_interactions.interactions_limiter),
]


@pytest.mark.parametrize(("method", "path", "limiter"), _BOT_LIMITED, ids=[f"{m} {p}" for m, p, _ in _BOT_LIMITED])
async def test_the_bots_signed_out_routes_refuse_past_their_budget(
    bot_client: AsyncClient, method: str, path: str, limiter: ClientNetworkLimiter,
) -> None:
    await assert_route_refused_past_budget(bot_client, method, path, limiter)


async def test_the_containers_own_healthcheck_is_not_refused_for_outside_traffic(client: AsyncClient) -> None:
    """The container polls /health from loopback with no forwarded address: a key outside traffic never spends."""
    outside = client_request(forwarded_for="2001:db8:f2::1")
    for _ in range(rate_limit.health_limiter.max_attempts):
        rate_limit.health_limiter.check(outside)
    assert (await client.get("/health", headers={"X-Forwarded-For": "2001:db8:f2::1"})).status_code == 429
    assert (await client.get("/health")).status_code != 429
