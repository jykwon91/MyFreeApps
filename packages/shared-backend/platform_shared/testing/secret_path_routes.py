"""Every route with a secret in its path is scrubbed from what Sentry is sent.

``secret_path_route_problems(app)`` finds every route the app serves, including the
ones of included routers, whose path template has a parameter named like a secret
(``token``, ``secret``, ``key``...; see ``platform_shared.core.sentry_constants``).
It starts the real Sentry SDK the way production does, after the app and its routes
exist: ``init_sentry`` with an in-memory transport and every trace kept, then the
registration the app's lifespan makes. It sends each such route a real request,
through a client with the app's own ``root_path``, holding a probe value in the secret
parameter, and returns one line per route whose probe value is anywhere in what the
SDK sent: the request's span, the spans of the database calls it made, an event an
error in it raised.

It fails for a route the scrub can't read, and for an ``init_sentry`` that registers
no ``before_send`` or ``before_send_span``. That the lifespan registers the routes is
checked by ``tests/test_lifespan.py`` in the shared suite.
"""
from __future__ import annotations

import re
from collections.abc import Iterator
from contextlib import contextmanager
from typing import cast
from unittest.mock import patch

import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations import Integration
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.sqlalchemy import SqlalchemyIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

from platform_shared.core.mounted_routes import flat_routes
from platform_shared.core.observability import init_sentry
from platform_shared.core.route_template import is_secret_parameter_name, parameter_converters
from platform_shared.core.secret_path_registry import register_secret_path_routes
from platform_shared.testing.capturing_transport import CapturingTransport

_PROBE = "probe-secret-value-"
_DSN = "https://public@example.invalid/1"
_PARAMETER = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)(?::[A-Za-z_][A-Za-z0-9_]*)?\}")
_PLAIN_VALUES = {
    "uuid": "00000000-0000-4000-8000-000000000001",
    "int": "1",
    "float": "1.5",
    "path": "plain1/plain2",
    "str": "plain1",
}
_SECRET_VALUES = {"int": "123456789012", "float": "123456789.012"}


def _integrations() -> list[Integration]:
    return [StarletteIntegration(), FastApiIntegration(), SqlalchemyIntegration(), HttpxIntegration()]


@contextmanager
def _production_sentry(app: FastAPI) -> Iterator[CapturingTransport]:
    """``init_sentry`` as the lifespan runs it, with every trace kept and nothing sent."""
    real_init = sentry_sdk.init

    def init_in_memory(**options: object) -> object:
        integrations = cast(list[Integration], options["integrations"])
        return real_init(
            **{
                **options,
                "integrations": [*integrations, *_integrations()],
                "traces_sampler": lambda _context: 1.0,
            },
            transport=CapturingTransport,
            default_integrations=False,
        )

    with patch.object(sentry_sdk, "init", init_in_memory):
        init_sentry(dsn=_DSN, environment="test")
    register_secret_path_routes(app)
    client = sentry_sdk.get_client()
    transport = client.transport
    assert isinstance(transport, CapturingTransport)
    try:
        with sentry_sdk.isolation_scope() as scope:
            scope.clear_breadcrumbs()
            yield transport
    finally:
        client.close()
        sentry_sdk.get_global_scope().set_client(None)
        register_secret_path_routes(FastAPI())


def _request_path(template: str, tag: int = 0) -> tuple[str, list[str]]:
    """``template`` with a probe (made unique by ``tag``) in each secret parameter and a plain value in the others, and the probes."""
    converters = parameter_converters(template)
    probes: list[str] = []

    def value(match: re.Match[str]) -> str:
        name = match.group(1)
        converter = converters[name]
        if not is_secret_parameter_name(name):
            return _PLAIN_VALUES.get(converter, _PLAIN_VALUES["str"])
        probe = _SECRET_VALUES.get(converter) or f"{_PROBE}{name}-{tag}"
        probes.append(probe)
        return f"{probe}/rest" if converter == "path" else probe

    return _PARAMETER.sub(value, template), probes


def _secret_requests(app: FastAPI) -> list[tuple[str, str, str, list[str]]]:
    """(method, template, path, probes) for each method of each route with a secret in its path."""
    requests: set[tuple[str, str]] = set()
    for route in flat_routes(app):
        template = getattr(route, "path", None)
        if isinstance(template, str) and _request_path(template)[1]:
            methods = getattr(route, "methods", None) or {"GET"}
            requests.update((method, template) for method in methods if method not in {"HEAD", "OPTIONS"})
    return [
        (method, template, *_request_path(template, tag))
        for tag, (method, template) in enumerate(sorted(requests))
    ]


def secret_path_route_problems(app: FastAPI) -> list[str]:
    requests = _secret_requests(app)
    problems: list[str] = []
    with _production_sentry(app) as transport:
        client = TestClient(app, root_path=app.root_path, raise_server_exceptions=False)
        for method, _template, path, _probes in requests:
            client.request(method, path)
        sentry_sdk.flush()
        sent = transport.sent_bytes()
    for method, template, _path, probes in requests:
        if any(probe.encode() in sent for probe in probes):
            problems.append(f"{method} {template}: a secret path value is in what Sentry is sent")
    return problems
