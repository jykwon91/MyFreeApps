"""Every route a signed-out caller can reach must be rate limited, or exempt with a reason.

``anonymous_route_problems(app, exempt=...)`` walks every route the app serves,
including the ones of included routers, and returns one line per problem:

- an **anonymous** route that charges no rate limiter and is not in ``exempt``;
- a route type it can't read (a ``Mount``, a plain Starlette ``Route``) that is
  not in ``exempt``, so a sub-application can't hide routes from the walk;
- an ``exempt`` entry that names no route, or a route that is limited or signed
  in after all, so the list can't go stale;
- an anonymous route whose only limit is charged inside its endpoint, not in a
  dependency, unless ``limited_in_endpoint`` lists it with a reason. A limit in
  a dependency runs before the endpoint does any work, so nothing the endpoint
  does first (read and parse a body, look up a token, raise) escapes it. FastAPI
  parses a declared body parameter before any dependency runs, so for those
  routes a dependency limit still comes after the JSON parse; it is the
  endpoint's own work it guards.

A route is **signed in** when its dependency tree (route, router and app
dependencies, and theirs) contains a fastapi-users user dependency
(``Authenticator.current_user`` / ``current_user_token``) that answers a request
without credentials with 401. The 401 is asked of the dependency itself, on a
throwaway app, so ``current_user(optional=True)`` (which lets the request
through as ``None``) reads as anonymous. Every other route is anonymous: one
guarded only by a webhook signature, an API key, a bearer secret or a captcha
is reachable without an account, so it needs a limit or a reasoned exemption.

A route is **limited** when its endpoint or any dependency in its tree charges a
``RateLimiter`` / ``ClientNetworkLimiter`` (see ``limiter_charges``).

Routes are named ``"METHOD /path"`` (``"GET /health"``); a route serving several
methods has one name per method. FastAPI's own documentation routes
(``openapi_url``, ``docs_url``, ``redoc_url`` and the Swagger OAuth2 redirect)
are skipped.
"""
from __future__ import annotations

from collections.abc import Callable, Iterator, Mapping
from typing import cast

import fastapi.routing as fastapi_routing
from fastapi import Depends, FastAPI, status
from fastapi.dependencies.models import Dependant
from fastapi.routing import APIRoute, APIWebSocketRoute
from fastapi.testclient import TestClient

from platform_shared.testing.limiter_charges import (
    DEFAULT_OWN_PACKAGES,
    LimiterChargeReader,
)
from platform_shared.testing.route_verdict import RouteVerdict

_FASTAPI_USERS_DEPENDENCIES = (
    "Authenticator.current_user.<locals>.",
    "Authenticator.current_user_token.<locals>.",
)


def _flat_routes(app: FastAPI) -> list[object]:
    # FastAPI 0.140+ keeps included routers as lazy entries and flattens them with
    # iter_route_contexts (the walk its own OpenAPI generator uses); older versions
    # copy every route into app.routes.
    iterate = getattr(fastapi_routing, "iter_route_contexts", None)
    return list(iterate(app.routes)) if iterate is not None else list(app.routes)


def _original(route: object) -> object:
    return getattr(route, "original_route", route)


def _docs_paths(app: FastAPI) -> frozenset[str]:
    paths = (app.openapi_url, app.docs_url, app.redoc_url, app.swagger_ui_oauth2_redirect_url)
    return frozenset(path for path in paths if path)


def _dependency_calls(dependant: Dependant) -> Iterator[Callable[..., object]]:
    for dependency in dependant.dependencies:
        if dependency.call is not None:
            yield dependency.call
        yield from _dependency_calls(dependency)


def _is_fastapi_users_dependency(call: Callable[..., object]) -> bool:
    qualname = getattr(call, "__qualname__", "")
    return qualname.startswith(_FASTAPI_USERS_DEPENDENCIES)


def _refuses_signed_out(call: Callable[..., object], overrides: Mapping[Callable[..., object], Callable[..., object]]) -> bool:
    """Ask the dependency itself: does a request with no credentials get a 401?

    The probe takes the app's ``dependency_overrides``, so a test that swaps out
    the database session keeps it swapped out here.
    """
    probe = FastAPI()
    probe.dependency_overrides = dict(overrides)

    @probe.get("/probe")
    async def _probe(user: object = Depends(call)) -> dict[str, bool]:
        return {"user": user is not None}

    with TestClient(probe) as client:
        return client.get("/probe").status_code == status.HTTP_401_UNAUTHORIZED


class AnonymousRouteWalk:
    """One app's routes, each classified as signed in or not and limited or not."""

    def __init__(self, app: FastAPI, own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES) -> None:
        self._app = app
        self._reader = LimiterChargeReader(own_packages)
        self._refuses: dict[int, bool] = {}

    def _signed_in(self, calls: list[Callable[..., object]]) -> bool:
        for call in calls:
            if not _is_fastapi_users_dependency(call):
                continue
            if id(call) not in self._refuses:
                self._refuses[id(call)] = _refuses_signed_out(call, self._app.dependency_overrides)
            if self._refuses[id(call)]:
                return True
        return False

    def verdicts(self) -> list[RouteVerdict]:
        docs = _docs_paths(self._app)
        found: list[RouteVerdict] = []
        for route in _flat_routes(self._app):
            original = _original(route)
            path = getattr(route, "path", "") or getattr(original, "path", "")
            if isinstance(original, APIRoute | APIWebSocketRoute):
                dependant = cast(Dependant, getattr(route, "dependant"))
                endpoint = cast(Callable[..., object], getattr(route, "endpoint"))
                calls = [endpoint, *_dependency_calls(dependant)]
                signed_in = self._signed_in(calls)
                by_dependency = any(self._reader.charges_a_limiter(call) for call in calls[1:])
                limited = by_dependency or self._reader.charges_a_limiter(endpoint)
                methods = sorted(cast(set[str], getattr(route, "methods"))) if isinstance(original, APIRoute) else ["WEBSOCKET"]
                found.extend(
                    RouteVerdict(f"{method} {path}", signed_in, limited, True, by_dependency) for method in methods
                )
                continue
            if path in docs:
                continue
            methods = sorted(getattr(route, "methods", None) or ["ANY"])
            found.extend(RouteVerdict(f"{method} {path}", False, False, False) for method in methods)
        return found


def anonymous_route_problems(
    app: FastAPI,
    *,
    exempt: Mapping[str, str],
    limited_in_endpoint: Mapping[str, str] | None = None,
    own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES,
) -> list[str]:
    """Each anonymous unlimited route, unreadable route and stale exemption, one line each.

    ``exempt`` maps ``"METHOD /path"`` to why that route needs no limit (a
    health check, a static file). ``limited_in_endpoint`` maps a route whose
    limit is charged only inside its endpoint to why it can't be a dependency
    (the budget depends on the parsed body). An empty reason counts as a problem.
    """
    in_endpoint = limited_in_endpoint or {}
    verdicts = {verdict.name: verdict for verdict in AnonymousRouteWalk(app, own_packages).verdicts()}
    problems: list[str] = []
    for name, verdict in sorted(verdicts.items()):
        if name in exempt:
            continue
        if not verdict.readable:
            problems.append(f"{name}: not an API route, so the walk can't read it (exempt it with a reason)")
        elif not verdict.signed_in and not verdict.limited:
            problems.append(f"{name}: anonymous and charges no rate limiter")
        elif not verdict.signed_in and not verdict.limited_by_dependency and name not in in_endpoint:
            problems.append(f"{name}: its only rate limit is inside the endpoint (move it to a dependency)")
    for name, reason in sorted(exempt.items()):
        verdict = verdicts.get(name)
        if not reason.strip():
            problems.append(f"{name}: exempt with no reason")
        if verdict is None:
            problems.append(f"{name}: exempt, but the app serves no such route")
        elif verdict.signed_in:
            problems.append(f"{name}: exempt, but it needs a signed-in user (drop the exemption)")
        elif verdict.limited:
            problems.append(f"{name}: exempt, but it is rate limited (drop the exemption)")
    for name, reason in sorted(in_endpoint.items()):
        verdict = verdicts.get(name)
        if not reason.strip():
            problems.append(f"{name}: limited in the endpoint with no reason")
        if verdict is None:
            problems.append(f"{name}: listed as limited in the endpoint, but the app serves no such route")
        elif verdict.signed_in or not verdict.limited or verdict.limited_by_dependency:
            problems.append(f"{name}: listed as limited in the endpoint, but it isn't (drop it)")
    return problems


def route_verdict(app: FastAPI, name: str, own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES) -> RouteVerdict:
    """The walk's verdict for one ``"METHOD /path"``; ``KeyError`` when the app serves none."""
    for verdict in AnonymousRouteWalk(app, own_packages).verdicts():
        if verdict.name == name:
            return verdict
    raise KeyError(name)
