"""Drive every anonymous route and check what its rate limit really does.

``anonymous_routes`` reads the code; this sends requests. For each anonymous
route that is not exempt, ``anonymous_route_probe_problems`` sends one request
from a network of its own and records, in order, what the app did
(``route_probe_recorder``). It then asks three things the code reading can't:

1. **Keyed on the caller's network.** Some limiter was charged a key that is
   exactly the caller's network (``client_network_key`` or ``client_wide_network_key``).
   A plain ``RateLimiter`` charged one global string, or a value the caller picks
   (an email, a token, a header joined to the network), is a limit the walk counts but
   one caller can't be told apart by, so it does not satisfy this.
2. **Charged first.** That charge came before the database was touched (a
   connection made or a statement run; opening a session does neither) and before
   the endpoint ran. The endpoint is not run for real: the probe
   stands in for it. Not checked here, and not checkable: FastAPI reads and
   parses a request body before it runs any dependency, so no limit can come
   before that; and a dependency that does other work but opens no session
   isn't seen. A route whose limit is charged inside its endpoint
   (``limited_in_endpoint``) skips this and runs its endpoint for real, so it
   needs a ``requests`` entry the endpoint accepts.
3. **Refuses with 429.** For each limiter the request charged on the caller's network
   (a route can charge several, and the first one spent would hide the rest), on a network of
   its own: spend that limiter's budget for the key it charged, send the request again, and
   expect 429. The endpoint is stubbed on this request too.

A route the probe can't drive at all is listed in ``not_probed`` with a reason. One
that answers 429 only with a database behind it (a login refusal is written to
``auth_events`` first) is listed in ``refusal_not_driven``: questions 1 and 2 still
apply, question 3 is skipped. A stale entry is a problem, as is one without a reason.
"""
from __future__ import annotations

import itertools
from collections.abc import Mapping

import httpx
from fastapi import FastAPI, status

from platform_shared.core.rate_limiter import RateLimiter
from platform_shared.core.client_network import client_network_key, client_wide_network_key
from platform_shared.testing.anonymous_routes import AnonymousRouteWalk
from platform_shared.testing.client_request import client_request
from platform_shared.testing.limiter_charges import DEFAULT_OWN_PACKAGES
from platform_shared.testing.probe_charge import ProbeCharge
from platform_shared.testing.probe_milestone import ProbeMilestone
from platform_shared.testing.probe_request import ProbeRequest
from platform_shared.testing.route_probe_recorder import ENDPOINT_REACHED_HEADER, ProbeRecorder
from platform_shared.testing.route_url import url_for_pattern

_BODY_METHODS = frozenset({"POST", "PUT", "PATCH"})


# Counted across calls, so a limiter that outlives one call (a module-level one) never has the next probe's network spent.
_PROBES = itertools.count(1)


def _address(route_number: int, limiter_index: int = 0) -> str:
    """A network of its own per route and limiter: ``2001:db8:<n>::1``, so no two share a /64 or a /48."""
    return f"2001:db8:{route_number * 256 + limiter_index:x}::1"


def _request_for(method: str, pattern: str, probe: ProbeRequest | None, address: str) -> httpx.Request:
    probe = probe or ProbeRequest()
    body = probe.json if probe.json is not None else ({} if method in _BODY_METHODS else None)
    return httpx.Request(
        method,
        f"http://probe{probe.path or url_for_pattern(pattern)}",
        params=dict(probe.params),
        headers={**probe.headers, "X-Forwarded-For": address},
        json=body,
    )


def _on_the_callers_network(charge: ProbeCharge, address: str) -> bool:
    """The key is the caller's network and nothing else: a key that also holds a header or a token is not one."""
    request = client_request(forwarded_for=address)
    return charge.key in (client_network_key(request), client_wide_network_key(request))


def _describe(charges: list[ProbeCharge]) -> str:
    keys = sorted({f"{charge.key!r}" for charge in charges})
    return f"it charged only {', '.join(keys)}" if keys else "no limiter was charged"


async def _sent(
    client: httpx.AsyncClient, request: httpx.Request, *, in_endpoint: bool,
) -> tuple[ProbeRecorder, httpx.Response]:
    """Send ``request`` with a recorder around it: the endpoint is stubbed unless the route is listed for it."""
    recorder = ProbeRecorder(run_endpoint=in_endpoint)
    with recorder.recording():
        response = await client.send(request)
    return recorder, response


def _distinct_limiters(charges: list[ProbeCharge]) -> list[RateLimiter]:
    found: list[RateLimiter] = []
    for charge in charges:
        if not any(charge.limiter is seen for seen in found):
            found.append(charge.limiter)
    return found


async def _probe_one(
    app: FastAPI,
    name: str,
    probe: ProbeRequest | None,
    *,
    in_endpoint: bool,
    drive_refusal: bool,
    route_number: int,
) -> list[str]:
    method, pattern = name.split(" ", 1)
    address = _address(route_number)
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://probe") as client:
        recorder, first = await _sent(client, _request_for(method, pattern, probe, address), in_endpoint=in_endpoint)
        on_network = [charge for charge in recorder.charges() if _on_the_callers_network(charge, address)]
        if not on_network:
            return [
                f"{name}: no limiter was charged the caller's network as its key ({_describe(recorder.charges())}; "
                f"answered {first.status_code}); key it on client_network_key, or give the probe a request that reaches the limit"
            ]
        problems: list[str] = []
        charged_at = recorder.events.index(on_network[0])
        late = [
            milestone.value
            for milestone in ProbeMilestone
            if (at := recorder.index_of(milestone)) is not None and at < charged_at
        ]
        if late and not in_endpoint:
            problems.append(f"{name}: charged its network limit only after the {' and '.join(late)} (move it first)")
        if not drive_refusal:
            return problems
        limiters = _distinct_limiters(on_network)
        for index, limiter in enumerate(limiters):
            # Each limiter gets a network of its own: the first one spent would refuse before the next is charged.
            spent_address = address if index == 0 else _address(route_number, index)
            request = _request_for(method, pattern, probe, spent_address)
            if index:
                recorder, _ = await _sent(client, request, in_endpoint=in_endpoint)
            spent = next(
                charge for charge in recorder.charges() if charge.limiter is limiter and _on_the_callers_network(charge, spent_address)
            )
            for _ in range(limiter.max_attempts):
                recorder.original_try_acquire(limiter, spent.key)
            _, again = await _sent(client, request, in_endpoint=in_endpoint)
            if again.status_code != status.HTTP_429_TOO_MANY_REQUESTS:
                which = f" (network limit {index + 1} of {len(limiters)} charged)" if len(limiters) > 1 else ""
                problems.append(f"{name}: answered {again.status_code}, not 429, with its network limit spent{which}")
        return problems


async def _check_the_endpoint_is_stubbed() -> None:
    """Fail loudly if FastAPI stops calling ``run_endpoint_function``: the probe would then run real endpoints."""
    app = FastAPI()
    reached: list[bool] = []

    @app.get("/probe")
    async def probe() -> None:
        reached.append(True)

    recorder = ProbeRecorder(run_endpoint=False)
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://probe") as client:
        with recorder.recording():
            response = await client.get("/probe")
    if reached or response.headers.get(ENDPOINT_REACHED_HEADER) != "1":
        raise RuntimeError(
            "the probe's stand-in for the endpoint was not used: this FastAPI no longer calls "
            "fastapi.routing.run_endpoint_function, so a probed route would run its real endpoint",
        )


async def anonymous_route_probe_problems(
    app: FastAPI,
    *,
    exempt: Mapping[str, str],
    not_probed: Mapping[str, str],
    refusal_not_driven: Mapping[str, str] | None = None,
    limited_in_endpoint: Mapping[str, str] | None = None,
    requests: Mapping[str, ProbeRequest] | None = None,
    own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES,
) -> list[str]:
    """Each anonymous route whose limit fails one of the three questions above, and each stale entry.

    ``exempt`` and ``limited_in_endpoint`` are the lists ``anonymous_route_problems``
    takes (an exempt route is not probed). ``not_probed`` maps a route the probe can't
    drive to why; ``refusal_not_driven`` one whose 429 can't be seen without a database.
    ``requests`` gives a route the request that reaches its limit.
    """
    in_endpoint = limited_in_endpoint or {}
    no_refusal = refusal_not_driven or {}
    given = requests or {}
    verdicts = {verdict.name: verdict for verdict in AnonymousRouteWalk(app, own_packages).verdicts()}
    anonymous = sorted(
        name for name, verdict in verdicts.items() if not verdict.signed_in and verdict.readable and name not in exempt
    )
    await _check_the_endpoint_is_stubbed()
    problems: list[str] = []
    for name in anonymous:
        if name in not_probed:
            continue
        if name.startswith("WEBSOCKET "):
            problems.append(f"{name}: a WebSocket route can't be probed over HTTP (list it in not_probed with a reason)")
            continue
        problems += await _probe_one(
            app, name, given.get(name), in_endpoint=name in in_endpoint, drive_refusal=name not in no_refusal, route_number=next(_PROBES),
        )
    driven = [name for name in anonymous if name not in not_probed]
    for label, listed, valid in (
        ("not_probed", not_probed, anonymous),
        ("refusal_not_driven", no_refusal, driven),
        ("requests", given, driven),
    ):
        for name in sorted(listed):
            if name not in valid:
                problems.append(f"{name}: listed in {label}, but it isn't an anonymous route the probe would drive (drop it)")
    for label, listed in (("not_probed", not_probed), ("refusal_not_driven", no_refusal)):
        for name, reason in sorted(listed.items()):
            if not reason.strip():
                problems.append(f"{name}: in {label} with no reason")
    return problems
