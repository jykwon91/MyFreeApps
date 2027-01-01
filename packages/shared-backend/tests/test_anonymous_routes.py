"""The anonymous-route walk: what counts as signed in, what counts as limited, and the exemption list."""
from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from typing import Any
from unittest.mock import MagicMock

import pytest
from fastapi import APIRouter, Depends, FastAPI, Request, WebSocket
from fastapi.staticfiles import StaticFiles
from fastapi_users import FastAPIUsers
from fastapi_users.authentication import AuthenticationBackend, BearerTransport

from platform_shared.core.provider_webhook_limit import check_provider_webhook_limit
from platform_shared.core.rate_limit import (
    ClientNetworkLimiter,
    RateLimiter,
    check_user_rate_limit,
    make_check_client_network_limit,
)
from platform_shared.testing.anonymous_routes import anonymous_route_problems, route_verdict

# Functions in this file stand in for an app's own code.
_OWN = ("tests", "platform_shared")

_LIMITER = ClientNetworkLimiter(max_attempts=5, window_seconds=60)
_PLAIN = RateLimiter(max_attempts=5, window_seconds=60)
_LIMITS = {"read": ClientNetworkLimiter(max_attempts=5, window_seconds=60)}


class _NoUser:
    async def read_token(self, *_args: Any) -> None:
        return None


async def _get_user_manager() -> AsyncIterator[MagicMock]:
    yield MagicMock()


_backend = AuthenticationBackend(name="jwt", transport=BearerTransport(tokenUrl="login"), get_strategy=_NoUser)
_users = FastAPIUsers(_get_user_manager, [_backend])
current_active_user = _users.current_user(active=True, verified=True)
current_user_optional = _users.current_user(active=True, verified=True, optional=True)


async def current_org(user: Any = Depends(current_active_user)) -> Any:
    return user


def _charge_through_a_helper(request: Request) -> None:
    _LIMITER.check(request)


class _CallableLimit:
    def __init__(self, limiter: ClientNetworkLimiter) -> None:
        self._limiter = limiter

    async def __call__(self, request: Request) -> None:
        self._limiter.check(request)


def _app() -> FastAPI:
    app = FastAPI()
    signed_in = APIRouter(dependencies=[Depends(current_active_user)])

    @signed_in.get("/router-level")
    async def router_level() -> None: ...

    app.include_router(signed_in, prefix="/signed-in")

    @app.get("/me")
    async def me(user: Any = Depends(current_active_user)) -> None: ...

    @app.get("/org")
    async def org(org: Any = Depends(current_org)) -> None: ...

    @app.get("/maybe")
    async def maybe(user: Any = Depends(current_user_optional)) -> None: ...

    @app.get("/open")
    async def open_route() -> None: ...

    @app.get("/in-body")
    async def in_body(request: Request) -> None:
        _LIMITER.check(request)

    @app.get("/dependency", dependencies=[Depends(make_check_client_network_limit(_LIMITER, "Dependency"))])
    async def dependency() -> None: ...

    @app.get("/helper")
    async def helper(request: Request) -> None:
        _charge_through_a_helper(request)

    @app.get("/alias")
    async def alias(request: Request) -> None:
        limiter = _LIMITS["read"]
        limiter.check(request)

    @app.post("/webhook")
    async def webhook(request: Request) -> None:
        check_provider_webhook_limit(_LIMITER, request, "Test webhook")

    @app.get("/callable", dependencies=[Depends(_CallableLimit(_LIMITER))])
    async def callable_dependency() -> None: ...

    @app.get("/plain-key")
    async def plain_key(request: Request) -> None:
        _PLAIN.check("one-global-key")

    @app.get("/only-reads-the-limiter")
    async def only_reads_the_limiter() -> dict[str, int]:
        _LIMITER.reset()
        return {"max": _LIMITER.max_attempts}

    @app.get("/only-asks-how-long")
    async def only_asks_how_long(request: Request) -> None:
        _LIMITER.retry_after_seconds(request)

    @app.get("/only-checks-the-type")
    async def only_checks_the_type() -> None:
        isinstance(_LIMITER, ClientNetworkLimiter)

    @app.get("/only-logs-it")
    async def only_logs_it() -> None:
        logging.getLogger(__name__).debug("%s", _LIMITER)

    @app.get("/only-defines-a-charge")
    async def only_defines_a_charge(request: Request) -> None:
        def never_called() -> None:
            _LIMITER.check(request)

    @app.get("/user-keyed")
    async def user_keyed(user: Any = Depends(current_user_optional)) -> None:
        check_user_rate_limit(user.id, _PLAIN)

    @app.websocket("/socket")
    async def socket(websocket: WebSocket) -> None: ...

    return app


@pytest.fixture(scope="module")
def app() -> FastAPI:
    return _app()


@pytest.mark.parametrize("name", ["GET /me", "GET /org", "GET /signed-in/router-level"])
def test_a_required_user_anywhere_in_the_dependency_tree_is_signed_in(app: FastAPI, name: str) -> None:
    assert route_verdict(app, name, _OWN).signed_in


@pytest.mark.parametrize("name", ["GET /maybe", "GET /open", "WEBSOCKET /socket"])
def test_an_optional_user_or_none_is_anonymous(app: FastAPI, name: str) -> None:
    assert not route_verdict(app, name, _OWN).signed_in


@pytest.mark.parametrize(
    "name",
    [
        "GET /in-body",
        "GET /dependency",
        "GET /helper",
        "GET /alias",
        "POST /webhook",
        "GET /callable",
        "GET /plain-key",
        "GET /user-keyed",
    ],
)
def test_every_way_a_route_charges_a_limiter_counts(app: FastAPI, name: str) -> None:
    assert route_verdict(app, name, _OWN).limited


@pytest.mark.parametrize(
    "name",
    [
        "GET /open",
        "GET /maybe",
        "GET /only-reads-the-limiter",
        "GET /only-asks-how-long",
        "GET /only-checks-the-type",
        "GET /only-logs-it",
        "GET /only-defines-a-charge",
    ],
)
def test_reading_or_resetting_a_limiter_is_not_a_limit(app: FastAPI, name: str) -> None:
    assert not route_verdict(app, name, _OWN).limited


# The demo's routes whose only limit is charged inside the endpoint (each a way of charging one).
_IN_ENDPOINT = {
    name: "demo"
    for name in ("GET /in-body", "GET /helper", "GET /alias", "POST /webhook", "GET /plain-key", "GET /user-keyed")
}


def _problems(app: FastAPI, exempt: dict[str, str]) -> list[str]:
    return anonymous_route_problems(app, exempt=exempt, limited_in_endpoint=_IN_ENDPOINT, own_packages=_OWN)


def test_each_anonymous_unlimited_route_is_a_problem_and_signed_in_or_limited_ones_are_not(app: FastAPI) -> None:
    assert _problems(app, {}) == [
        "GET /maybe: anonymous and charges no rate limiter",
        "GET /only-asks-how-long: anonymous and charges no rate limiter",
        "GET /only-checks-the-type: anonymous and charges no rate limiter",
        "GET /only-defines-a-charge: anonymous and charges no rate limiter",
        "GET /only-logs-it: anonymous and charges no rate limiter",
        "GET /only-reads-the-limiter: anonymous and charges no rate limiter",
        "GET /open: anonymous and charges no rate limiter",
        "WEBSOCKET /socket: anonymous and charges no rate limiter",
    ]


def test_an_exempt_route_with_a_reason_passes(app: FastAPI) -> None:
    unlimited = [problem.split(":")[0] for problem in _problems(app, {})]
    exempt = {name: "test" for name in unlimited}
    assert _problems(app, exempt) == []


def test_stale_or_unexplained_exemptions_are_problems(app: FastAPI) -> None:
    unlimited = [problem.split(":")[0] for problem in _problems(app, {})]
    exempt = {
        **{name: "test" for name in unlimited},
        "GET /open": " ",
        "GET /gone": "was removed",
        "GET /me": "signed in anyway",
        "GET /in-body": "limited anyway",
    }
    assert _problems(app, exempt) == [
        "GET /gone: exempt, but the app serves no such route",
        "GET /in-body: exempt, but it is rate limited (drop the exemption)",
        "GET /me: exempt, but it needs a signed-in user (drop the exemption)",
        "GET /open: exempt with no reason",
    ]


def test_a_route_limited_only_inside_its_endpoint_is_a_problem_unless_listed_with_a_reason(app: FastAPI) -> None:
    unlisted = anonymous_route_problems(app, exempt={}, own_packages=_OWN)
    assert "GET /in-body: its only rate limit is inside the endpoint (move it to a dependency)" in unlisted
    assert not any(problem.startswith("GET /dependency:") for problem in unlisted)
    assert route_verdict(app, "GET /dependency", _OWN).limited_by_dependency
    assert not route_verdict(app, "GET /in-body", _OWN).limited_by_dependency


def test_stale_or_unexplained_in_endpoint_entries_are_problems(app: FastAPI) -> None:
    unlimited = [problem.split(":")[0] for problem in _problems(app, {})]
    listed = {**_IN_ENDPOINT, "GET /in-body": "", "GET /gone": "x", "GET /dependency": "x", "GET /me": "x"}
    problems = anonymous_route_problems(
        app, exempt={name: "test" for name in unlimited}, limited_in_endpoint=listed, own_packages=_OWN,
    )
    assert problems == [
        "GET /dependency: listed as limited in the endpoint, but it isn't (drop it)",
        "GET /gone: listed as limited in the endpoint, but the app serves no such route",
        "GET /in-body: limited in the endpoint with no reason",
        "GET /me: listed as limited in the endpoint, but it isn't (drop it)",
    ]


def test_a_mount_cannot_hide_routes_from_the_walk(tmp_path: Any) -> None:
    app = FastAPI()
    app.mount("/static", StaticFiles(directory=tmp_path), name="static")
    assert anonymous_route_problems(app, exempt={}, own_packages=_OWN) == [
        "ANY /static: not an API route, so the walk can't read it (exempt it with a reason)",
    ]
    assert anonymous_route_problems(app, exempt={"ANY /static": "files"}, own_packages=_OWN) == []


def test_fastapi_documentation_routes_are_skipped() -> None:
    assert anonymous_route_problems(FastAPI(), exempt={}, own_packages=_OWN) == []


def test_a_limiter_outside_the_own_packages_is_not_followed(app: FastAPI) -> None:
    assert not route_verdict(app, "GET /helper", ("platform_shared",)).limited
