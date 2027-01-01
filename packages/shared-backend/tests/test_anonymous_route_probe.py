"""The anonymous-route probe: what each of its three questions catches, on a scratch app."""
from __future__ import annotations

import itertools
from collections.abc import AsyncIterator
from types import SimpleNamespace

import httpx
import pytest
from fastapi import Depends, FastAPI, HTTPException, Request, WebSocket
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from platform_shared.core.client_network import (
    client_network_key,
    client_wide_network_key,
)
from platform_shared.core.rate_limit import (
    ClientNetworkLimiter,
    RateLimiter,
    make_check_client_network_limit,
)
from platform_shared.testing import anonymous_route_probe
from platform_shared.testing.anonymous_route_probe import anonymous_route_probe_problems
from platform_shared.testing.client_request import client_request
from platform_shared.testing.probe_request import ProbeRequest
from platform_shared.testing.route_url import url_for_pattern

_OWN = ("tests", "platform_shared")

_GOOD = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_AFTER_QUERY = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_SESSION_ONLY = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_IN_ENDPOINT = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_SWALLOWED = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_PARSED_FIRST = ClientNetworkLimiter(max_attempts=1, window_seconds=60)
_MIXED = RateLimiter(max_attempts=3, window_seconds=60)
_FIRST_OF_TWO = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_SECOND_OF_TWO = RateLimiter(max_attempts=3, window_seconds=60)
_AFTER_CHECKOUT = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_GLOBAL = RateLimiter(max_attempts=3, window_seconds=60)
_CALLER_CHOSEN = RateLimiter(max_attempts=3, window_seconds=60)
_PLAIN_ON_NETWORK = RateLimiter(max_attempts=3, window_seconds=60)
_NEVER_REFUSES = RateLimiter(max_attempts=3, window_seconds=60)

_ENGINE = create_async_engine("sqlite+aiosqlite://")


async def _session() -> AsyncIterator[AsyncSession]:
    async with AsyncSession(_ENGINE) as session:
        yield session


class _Body(BaseModel):
    name: str


ENDPOINT_RUNS: list[str] = []
ADDRESSES: dict[str, str] = {}


def _charge_mixed(request: Request) -> None:
    _MIXED.check(f"{request.headers.get('x-device', '')}:{client_network_key(request)}")


def _charge_two(request: Request) -> None:
    _FIRST_OF_TWO.check(request)
    _SECOND_OF_TWO.try_acquire(client_network_key(request))


async def _charge_after_a_checkout(request: Request) -> None:
    async with _ENGINE.connect():
        pass
    _AFTER_CHECKOUT.check(request)


def _remember_the_address(request: Request) -> None:
    ADDRESSES[request.url.path] = request.headers["x-forwarded-for"]


def _charge_global() -> None:
    _GLOBAL.check("everyone")


def _charge_caller_chosen(email: str = "a@example.com") -> None:
    _CALLER_CHOSEN.check(email)


def _charge_plain_on_network(request: Request) -> None:
    _PLAIN_ON_NETWORK.check(client_network_key(request))


def _charge_and_ignore_the_refusal(request: Request) -> None:
    _NEVER_REFUSES.try_acquire(client_network_key(request))


def _charge_and_swallow_the_refusal(request: Request) -> None:
    try:
        _SWALLOWED.check(request)
    except HTTPException:
        return


async def _charge_after_a_query(request: Request, db: AsyncSession = Depends(_session)) -> None:
    await db.execute(text("SELECT 1"))
    _AFTER_QUERY.check(request)


async def _charge_with_a_session_open(request: Request, _db: AsyncSession = Depends(_session)) -> None:
    _SESSION_ONLY.check(request)


def _app() -> FastAPI:
    app = FastAPI()

    @app.get("/good", dependencies=[Depends(make_check_client_network_limit(_GOOD, "Good"))])
    async def good() -> None: ...

    @app.get("/plain-on-the-network", dependencies=[Depends(_charge_plain_on_network)])
    async def plain_on_the_network() -> None: ...

    @app.get("/global-key", dependencies=[Depends(_charge_global)])
    async def global_key() -> None: ...

    @app.get("/caller-chosen", dependencies=[Depends(_charge_caller_chosen)])
    async def caller_chosen() -> None: ...

    @app.get("/never-refuses", dependencies=[Depends(_charge_and_ignore_the_refusal)])
    async def never_refuses() -> None:
        ENDPOINT_RUNS.append("never-refuses")

    @app.get("/mixed-key", dependencies=[Depends(_charge_mixed)])
    async def mixed_key() -> None: ...

    @app.get("/second-limit-never-refuses", dependencies=[Depends(_charge_two)])
    async def second_limit_never_refuses() -> None: ...

    @app.get("/after-a-checkout", dependencies=[Depends(_charge_after_a_checkout)])
    async def after_a_checkout() -> None: ...

    @app.get("/records-its-address", dependencies=[Depends(_remember_the_address), Depends(make_check_client_network_limit(_GOOD, "Address"))])
    async def records_its_address() -> None: ...

    @app.get("/records-another-address", dependencies=[Depends(_remember_the_address), Depends(make_check_client_network_limit(_GOOD, "Address2"))])
    async def records_another_address() -> None: ...

    @app.get("/swallowed", dependencies=[Depends(_charge_and_swallow_the_refusal)])
    async def swallowed() -> None: ...

    @app.get("/after-a-query", dependencies=[Depends(_charge_after_a_query)])
    async def after_a_query() -> None: ...

    @app.get("/with-a-session-open", dependencies=[Depends(_charge_with_a_session_open)])
    async def with_a_session_open() -> None: ...

    @app.post("/needs-a-body", dependencies=[Depends(make_check_client_network_limit(_GOOD, "Body"))])
    async def needs_a_body(token: str) -> None: ...

    @app.post("/parses-a-body", dependencies=[Depends(make_check_client_network_limit(_PARSED_FIRST, "Parsed"))])
    async def parses_a_body(body: _Body) -> None: ...

    @app.get("/no-limiter")
    async def no_limiter() -> None: ...

    @app.post("/limited-in-the-endpoint")
    async def limited_in_the_endpoint(request: Request, token: str) -> None:
        _IN_ENDPOINT.check(request)

    @app.websocket("/socket")
    async def socket(websocket: WebSocket) -> None: ...

    return app


@pytest.fixture(autouse=True)
def _fresh_budgets() -> None:
    """Every limiter here has a constant-key or shared budget some probe spends: no test may inherit another's."""
    for value in globals().values():
        if isinstance(value, ClientNetworkLimiter | RateLimiter):
            value.reset()
    ENDPOINT_RUNS.clear()
    ADDRESSES.clear()


@pytest.fixture
def app() -> FastAPI:
    return _app()


async def _problems(
    app: FastAPI,
    *,
    not_probed: dict[str, str] | None = None,
    refusal_not_driven: dict[str, str] | None = None,
    limited_in_endpoint: dict[str, str] | None = None,
    requests: dict[str, ProbeRequest] | None = None,
) -> list[str]:
    exempt = {"GET /no-limiter": "scratch"}
    return await anonymous_route_probe_problems(
        app,
        exempt=exempt,
        not_probed=not_probed or {},
        refusal_not_driven=refusal_not_driven,
        limited_in_endpoint=limited_in_endpoint,
        requests=requests,
        own_packages=_OWN,
    )


_NO_CHARGE = (
    "{name}: no limiter was charged the caller's network as its key ({seen}; answered 200); "
    "key it on client_network_key, or give the probe a request that reaches the limit"
)
_BODY = {"POST /needs-a-body": ProbeRequest(params={"token": "x"})}
_LIMITED_IN_THE_ENDPOINT = {"POST /limited-in-the-endpoint": "the budget depends on the token"}
_ENDPOINT_REQUEST = {"POST /limited-in-the-endpoint": ProbeRequest(params={"token": "x"})}
_SOCKET = {"WEBSOCKET /socket": "no HTTP"}


async def test_each_way_a_limit_can_be_hollow_is_a_problem(app: FastAPI) -> None:
    problems = await _problems(
        app,
        not_probed={**_SOCKET, "POST /limited-in-the-endpoint": "skipped here"},
        requests=_BODY,
    )
    assert [problem for problem in problems if not problem.startswith("GET /mixed-key:")] == [
        "GET /after-a-checkout: charged its network limit only after the database access (move it first)",
        "GET /after-a-query: charged its network limit only after the database access (move it first)",
        _NO_CHARGE.format(name="GET /caller-chosen", seen="it charged only 'a@example.com'"),
        _NO_CHARGE.format(name="GET /global-key", seen="it charged only 'everyone'"),
        "GET /never-refuses: answered 200, not 429, with its network limit spent",
        "GET /second-limit-never-refuses: answered 200, not 429, with its network limit spent (network limit 3 of 3 charged)",
        "GET /swallowed: answered 200, not 429, with its network limit spent (network limit 1 of 2 charged)",
        "GET /swallowed: answered 200, not 429, with its network limit spent (network limit 2 of 2 charged)",
    ]


async def test_a_limit_charged_inside_the_endpoint_is_not_seen_unless_the_route_is_listed_for_it(app: FastAPI) -> None:
    unlisted = await _problems(app, not_probed=_SOCKET, requests={**_BODY, **_ENDPOINT_REQUEST})
    assert _NO_CHARGE.format(name="POST /limited-in-the-endpoint", seen="no limiter was charged") in unlisted
    listed = await _problems(
        app, not_probed=_SOCKET, requests={**_BODY, **_ENDPOINT_REQUEST}, limited_in_endpoint=_LIMITED_IN_THE_ENDPOINT,
    )
    assert not any(problem.startswith("POST /limited-in-the-endpoint") for problem in listed)


async def test_a_refusal_that_needs_a_database_can_be_listed_and_is_then_not_driven(app: FastAPI) -> None:
    without = await _problems(app, not_probed=_SOCKET, requests=_BODY)
    with_it = await _problems(
        app,
        not_probed=_SOCKET,
        requests=_BODY,
        refusal_not_driven={"GET /never-refuses": "the 429 is audited first", "GET /swallowed": "likewise"},
    )
    assert [p for p in without if p not in with_it and not p.startswith("GET /mixed-key:")] == [
        "GET /never-refuses: answered 200, not 429, with its network limit spent",
        "GET /swallowed: answered 200, not 429, with its network limit spent (network limit 1 of 2 charged)",
        "GET /swallowed: answered 200, not 429, with its network limit spent (network limit 2 of 2 charged)",
    ]


async def test_a_missing_body_does_not_keep_a_dependency_limit_from_being_reached(app: FastAPI) -> None:
    """The 422 for the absent body comes after the dependencies run, so no request needs a body to reach its limit."""
    problems = await _problems(app, not_probed=_SOCKET)
    assert not any(problem.startswith("POST /needs-a-body") for problem in problems)


async def test_a_websocket_route_needs_a_reason(app: FastAPI) -> None:
    problems = await _problems(app, requests=_BODY)
    assert "WEBSOCKET /socket: a WebSocket route can't be probed over HTTP (list it in not_probed with a reason)" in problems


async def test_stale_or_unexplained_entries_are_problems(app: FastAPI) -> None:
    problems = await _problems(
        app,
        not_probed={**_SOCKET, "GET /gone": "was removed", "GET /good": " "},
        refusal_not_driven={"GET /me": "no such route", "GET /never-refuses": ""},
        requests={**_BODY, "GET /nowhere": ProbeRequest()},
    )
    assert "GET /gone: listed in not_probed, but it isn't an anonymous route the probe would drive (drop it)" in problems
    assert "GET /good: in not_probed with no reason" in problems
    assert "GET /me: listed in refusal_not_driven, but it isn't an anonymous route the probe would drive (drop it)" in problems
    assert "GET /never-refuses: in refusal_not_driven with no reason" in problems
    assert "GET /nowhere: listed in requests, but it isn't an anonymous route the probe would drive (drop it)" in problems


async def test_a_good_route_passes_and_its_own_network_is_the_only_one_refused(app: FastAPI) -> None:
    problems = await _problems(app, not_probed=_SOCKET, requests=_BODY)
    assert not any(problem.startswith(("GET /good:", "GET /plain-on-the-network:", "GET /with-a-session-open:")) for problem in problems)


@pytest.mark.parametrize(
    ("pattern", "url"),
    [
        ("/lineups/{lineup_id}", "/lineups/probe-0000000000000000"),
        ("/stories/{story_id:uuid}", "/stories/00000000-0000-0000-0000-000000000001"),
        ("/items/{item_id:int}/x", "/items/1/x"),
        ("/files/{file_name:path}", "/files/probe/probe"),
        ("/calendar/{token}.ics", "/calendar/probe-0000000000000000.ics"),
        ("/health", "/health"),
    ],
)
def test_each_path_parameter_is_filled_with_a_value_its_converter_accepts(pattern: str, url: str) -> None:
    assert url_for_pattern(pattern) == url


async def test_a_body_is_read_before_any_dependency_so_no_limit_can_come_first_and_the_probe_does_not_claim_it(app: FastAPI) -> None:
    """What the probe can't prove: FastAPI reads and decodes the JSON before it runs the first dependency.

    A request whose body is not JSON is refused with 422 without charging the limit the route
    declares as a dependency. The probe passes the route all the same (it sends a body that parses).
    """
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://probe") as client:
        broken = await client.post(
            "/parses-a-body", content=b"{not json", headers={"content-type": "application/json", "X-Forwarded-For": "2001:db8:aaaa::1"},
        )
    assert broken.status_code == 422
    assert not any("parses-a-body" in problem for problem in await _problems(app, not_probed=_SOCKET))
    assert _PARSED_FIRST.retry_after_seconds(client_request(forwarded_for="2001:db8:aaaa::1")) is None


async def test_the_mixed_key_names_a_header_the_caller_picks(app: FastAPI) -> None:
    """A key that joins a header to the network is a fresh budget per header value, so it is not the caller's network."""
    problems = await _problems(app, not_probed=_SOCKET)
    mixed = next(problem for problem in problems if problem.startswith("GET /mixed-key:"))
    assert "no limiter was charged the caller's network as its key" in mixed


async def test_each_limiter_a_route_charges_on_the_network_is_driven_to_a_429(app: FastAPI) -> None:
    """The first limiter spent would refuse before the second is charged: each gets a network of its own."""
    problems = await _problems(app, not_probed=_SOCKET)
    assert [p for p in problems if p.startswith("GET /second-limit-never-refuses")] == [
        "GET /second-limit-never-refuses: answered 200, not 429, with its network limit spent (network limit 3 of 3 charged)",
    ]


async def test_the_endpoint_never_runs_even_when_the_limit_never_refuses(app: FastAPI) -> None:
    ENDPOINT_RUNS.clear()
    await _problems(app, not_probed=_SOCKET)
    assert ENDPOINT_RUNS == []


async def test_a_route_listed_for_refusal_not_driven_still_gets_its_key_and_order_checked(app: FastAPI) -> None:
    problems = await _problems(
        app,
        not_probed=_SOCKET,
        refusal_not_driven={name: "scratch" for name in ("GET /global-key", "GET /after-a-query", "GET /after-a-checkout", "GET /never-refuses")},
    )
    assert any(p.startswith("GET /global-key: no limiter was charged the caller's network") for p in problems)
    assert "GET /after-a-query: charged its network limit only after the database access (move it first)" in problems
    assert "GET /after-a-checkout: charged its network limit only after the database access (move it first)" in problems
    assert not any(p.startswith("GET /never-refuses") for p in problems)


async def test_each_route_is_probed_from_a_network_of_its_own(app: FastAPI) -> None:
    ADDRESSES.clear()
    await _problems(app, not_probed=_SOCKET)
    assert len(ADDRESSES) == 2
    assert len(set(ADDRESSES.values())) == 2


async def test_a_fastapi_that_never_calls_the_endpoint_stand_in_fails_loudly(app: FastAPI, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("platform_shared.testing.route_probe_recorder.fastapi_routing", SimpleNamespace(run_endpoint_function=None))
    with pytest.raises(RuntimeError, match="stand-in for the endpoint was not used"):
        await _problems(app, not_probed=_SOCKET)


_ONE = ClientNetworkLimiter(max_attempts=1, window_seconds=60)
_STRICT_IGNORED = RateLimiter(max_attempts=5, window_seconds=3600)
_TWICE = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_SWALLOWED_AFTER_TWICE = RateLimiter(max_attempts=3, window_seconds=60)
_NET_SWALLOWED = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_EVERYONE_ONCE = RateLimiter(max_attempts=1, window_seconds=60)
_GLOBAL_FIRST = RateLimiter(max_attempts=1, window_seconds=60)
_NET_AFTER_GLOBAL = ClientNetworkLimiter(max_attempts=3, window_seconds=60)
_MIXED_WIDE = RateLimiter(max_attempts=3, window_seconds=60)
_IGNORED_STRICT = RateLimiter(max_attempts=5, window_seconds=3600)
_SWALLOWED_ONE = ClientNetworkLimiter(max_attempts=1, window_seconds=60)


def _charge_one_then_a_strict_one_ignored(request: Request) -> None:
    _ONE.check(request)
    _STRICT_IGNORED.try_acquire(client_network_key(request))


def _charge_twice_then_swallow(request: Request) -> None:
    _TWICE.check(request)
    _TWICE.check(request)
    try:
        _SWALLOWED_AFTER_TWICE.check(client_network_key(request))
    except HTTPException:
        return


def _swallow_then_charge_a_global_one(request: Request) -> None:
    try:
        _NET_SWALLOWED.check(request)
    except HTTPException:
        pass
    _EVERYONE_ONCE.check("everyone")


def _charge_a_global_one_then_the_network(request: Request) -> None:
    _GLOBAL_FIRST.check("everyone")
    _NET_AFTER_GLOBAL.check(request)


def _charge_a_header_joined_to_the_wide_network(request: Request) -> None:
    _MIXED_WIDE.check(f"{request.headers.get('x-device', '')}:{client_wide_network_key(request)}")


def _ignore_a_strict_one_then_swallow_a_budget_of_one(request: Request) -> None:
    _IGNORED_STRICT.try_acquire(client_network_key(request))
    try:
        _SWALLOWED_ONE.check(request)
    except HTTPException:
        return


def _second_app() -> FastAPI:
    app = FastAPI()
    for path, dependency in {
        "/one-then-strict-ignored": _charge_one_then_a_strict_one_ignored,
        "/twice-then-swallowed": _charge_twice_then_swallow,
        "/swallowed-then-global": _swallow_then_charge_a_global_one,
        "/global-then-network": _charge_a_global_one_then_the_network,
        "/mixed-wide-key": _charge_a_header_joined_to_the_wide_network,
        "/ignored-then-swallowed-one": _ignore_a_strict_one_then_swallow_a_budget_of_one,
    }.items():
        app.add_api_route(path, _nothing, methods=["GET"], dependencies=[Depends(dependency)])
    return app


async def _nothing() -> None: ...


async def test_a_429_from_another_limit_is_not_credited_to_the_limiter_being_spent() -> None:
    problems = await anonymous_route_probe_problems(_second_app(), exempt={}, not_probed={}, own_packages=_OWN)
    by_route = {route: [p for p in problems if p.startswith(f"GET {route}:")] for route in (
        "/one-then-strict-ignored", "/twice-then-swallowed", "/swallowed-then-global", "/global-then-network", "/mixed-wide-key",
    )}
    assert by_route["/one-then-strict-ignored"] == [
        "GET /one-then-strict-ignored: the 429 with network limit 3 of 3 spent came from another limit, so its refusal was not seen",
    ]
    assert by_route["/twice-then-swallowed"] == [
        "GET /twice-then-swallowed: the 429 with network limit 3 of 3 spent came from another limit, so its refusal was not seen",
    ]
    assert by_route["/swallowed-then-global"] == [
        "GET /swallowed-then-global: the 429 with network limit 1 of 2 spent came from another limit, so its refusal was not seen",
        "GET /swallowed-then-global: the 429 with network limit 2 of 2 spent came from another limit, so its refusal was not seen",
    ]
    assert by_route["/global-then-network"] == [
        "GET /global-then-network: the 429 with network limit 1 of 2 spent came from another limit, so its refusal was not seen",
        "GET /global-then-network: network limit 2 of 2 was not charged on a fresh network (a limit before it refused first)",
    ]
    assert len(by_route["/mixed-wide-key"]) == 1
    assert by_route["/mixed-wide-key"][0].startswith("GET /mixed-wide-key: no limiter was charged the caller's network as its key")


async def test_networks_are_drawn_from_one_counter_and_never_become_an_invalid_address(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(anonymous_route_probe, "_NETWORKS", itertools.count(0xFFFF))
    app = FastAPI()
    app.add_api_route("/ok", _nothing, methods=["GET"], dependencies=[Depends(make_check_client_network_limit(ClientNetworkLimiter(3, 60), "Ok"))])
    # A ClientNetworkLimiter is two limiters, so the route needs a second network after the last one:
    # the probe says so instead of probing from an address the app can't read (it would fall back to 127.0.0.1).
    with pytest.raises(RuntimeError, match="all 65535 networks"):
        await anonymous_route_probe_problems(app, exempt={}, not_probed={}, own_packages=_OWN)


async def test_a_route_probed_on_the_last_network_is_still_driven(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(anonymous_route_probe, "_NETWORKS", itertools.count(0xFFFF))
    app = FastAPI()
    app.add_api_route("/ok", _nothing, methods=["GET"], dependencies=[Depends(make_check_client_network_limit(ClientNetworkLimiter(3, 60, wide_network_only=True), "Last"))])
    assert await anonymous_route_probe_problems(app, exempt={}, not_probed={}, own_packages=_OWN) == []


async def test_a_response_that_was_not_a_429_gets_one_message_not_two() -> None:
    problems = await anonymous_route_probe_problems(_second_app(), exempt={}, not_probed={}, own_packages=_OWN)
    first_limiter = [p for p in problems if p.startswith("GET /ignored-then-swallowed-one:") and "limit 1 of 3" in p]
    assert first_limiter == [
        "GET /ignored-then-swallowed-one: answered 200, not 429, with its network limit spent (network limit 1 of 3 charged)",
    ]
