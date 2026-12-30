"""URL query strings (user search terms, inputs) stay out of what Sentry is sent.

An outgoing HTTP call's breadcrumb and span, and an inbound request's event and
transaction, carry the URL. The tests send the real SDK, configured by
``init_sentry`` with the httpx and web integrations, a request whose query
holds a probe value, and check that the value is in nothing that was sent while
the scheme, host, path, status and the query's parameter names are.
"""

from __future__ import annotations

import logging
from unittest.mock import patch

import httpx
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations import Integration
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.stdlib import StdlibIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Event

from tests.sentry_capture import (
    CapturingTransport,
    captured_sentry,
    sent_bytes,
    sent_events,
)

_OUTGOING_SEARCH = "senior-python-engineer-in-austin"
_INBOUND_INPUT = "inbound-user-typed-this"
_UPSTREAM = "https://jsearch.example.com/search"
_logger = logging.getLogger("tests.url_query")


def _integrations() -> list[Integration]:
    return [
        HttpxIntegration(),
        StdlibIntegration(),
        StarletteIntegration(),
        FastApiIntegration(),
    ]


def _app() -> FastAPI:
    app = FastAPI()

    @app.get("/lookup")
    def _lookup() -> None:
        upstream = httpx.Client(
            transport=httpx.MockTransport(lambda _request: httpx.Response(429))
        )
        response = upstream.get(_UPSTREAM, params={"query": _OUTGOING_SEARCH, "page": "2"})
        _logger.warning("upstream refused: %s", response.status_code)

    return app


def _run_request(*, trace: bool) -> CapturingTransport:
    rate = 1.0 if trace else 0.0
    with (
        patch("platform_shared.core.sentry_sampling.TRACE_ROOT_SAMPLE_RATE", rate),
        captured_sentry(sentry_logs=False, extra_integrations=_integrations()) as transport,
    ):
        TestClient(_app()).get("/lookup", params={"q": _INBOUND_INPUT})
        sentry_sdk.flush()
    return transport


def _http_breadcrumb(event: Event) -> dict[str, object]:
    crumbs = event["breadcrumbs"]["values"]
    (crumb,) = [c for c in crumbs if c.get("category") == "httplib"]
    return crumb["data"]


class TestOutgoingRequestBreadcrumb:
    def test_the_search_term_is_not_sent_but_the_path_and_status_are(self) -> None:
        transport = _run_request(trace=False)
        (event,) = sent_events(transport)
        data = _http_breadcrumb(event)
        assert data["url"] == f"{_UPSTREAM}?query=%5BFiltered%5D&page=%5BFiltered%5D"
        assert data["http.query"] == "query=%5BFiltered%5D&page=%5BFiltered%5D"
        assert data["http.response.status_code"] == 429
        assert _OUTGOING_SEARCH.encode() not in sent_bytes(transport)

    def test_the_inbound_query_value_is_not_sent_in_the_event(self) -> None:
        transport = _run_request(trace=False)
        (event,) = sent_events(transport)
        assert event["request"]["query_string"] == "q=%5BFiltered%5D"
        assert _INBOUND_INPUT.encode() not in sent_bytes(transport)


class TestSpans:
    def test_neither_the_outgoing_nor_the_inbound_query_value_is_in_a_sent_trace(
        self,
    ) -> None:
        transport = _run_request(trace=True)
        sent = sent_bytes(transport)
        assert b"jsearch.example.com/search" in sent
        assert _OUTGOING_SEARCH.encode() not in sent
        assert _INBOUND_INPUT.encode() not in sent


