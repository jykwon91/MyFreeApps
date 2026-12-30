"""A URL an app puts in a span of its own stays out of what Sentry is sent.

The real SDK, configured by ``init_sentry`` with the web integrations, as production
runs it: the app is built first, Sentry starts, the routes with a secret in their path
are registered, then a request is served whose handler starts spans of its own around
a calendar feed's URL (``start_span(name=f"poll {url}")``, an attribute holding it) or
sets one on the request's span. Each is reduced as an outgoing request's span is,
while the request's own URL keeps its path, which ``sentry_path_scrubbing`` owns.
"""

from __future__ import annotations

from collections.abc import Callable
from contextlib import nullcontext
from unittest.mock import patch

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration

from platform_shared.core.secret_path_registry import register_secret_path_routes
from tests.sentry_capture import CapturingTransport, captured_sentry, sent_bytes

_SECRET = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_FEED = f"https://www.vrbo.com/icalendar/{_SECRET}.ics?terms=oncology-nurse#frag"
_SAFE_FEED = "https://www.vrbo.com/icalendar/{redacted}.ics?terms=[Filtered]"
_ORG = "0d6f2c1e-6c0b-4f55-9a52-2a3c1f0f7b11"
_Span = dict[str, object]


@pytest.fixture(autouse=True)
def _no_registered_routes_afterwards() -> None:
    yield
    register_secret_path_routes(FastAPI())


def _serve(handler: Callable[[], None], *, failing_scrub: bool = False) -> CapturingTransport:
    app = FastAPI()  # built before Sentry starts, as in production

    @app.get("/orgs/{org_id}/sync")
    def _sync(org_id: str) -> None:
        handler()

    failure = patch("platform_shared.core.sentry_url_scrubbing.scrub_path", side_effect=ValueError) if failing_scrub else nullcontext()
    with (
        failure,
        patch("platform_shared.core.sentry_sampling.TRACE_ROOT_SAMPLE_RATE", 1.0),
        captured_sentry(sentry_logs=False, extra_integrations=[StarletteIntegration(), FastApiIntegration()]) as transport,
    ):
        register_secret_path_routes(app)
        TestClient(app, raise_server_exceptions=False).get(f"/orgs/{_ORG}/sync")
        sentry_sdk.flush()
    return transport


def _spans(transport: CapturingTransport) -> list[_Span]:
    return [
        span
        for envelope in transport.envelopes
        for item in envelope.items
        if item.type == "span"
        for span in item.payload.json["items"]
    ]


def _attributes(span: _Span) -> dict[str, object]:
    attributes = span["attributes"]
    assert isinstance(attributes, dict)
    return {name: attribute["value"] for name, attribute in attributes.items()}


def _named(transport: CapturingTransport, name: str) -> _Span:
    (span,) = [span for span in _spans(transport) if span["name"] == name]
    return span


def test_a_custom_span_named_with_a_url_is_sent_with_the_reduced_url() -> None:
    def handler() -> None:
        with sentry_sdk.start_span(name=f"poll {_FEED}"):
            pass

    transport = _serve(handler)
    assert _SECRET.encode() not in sent_bytes(transport)
    assert _named(transport, f"poll {_SAFE_FEED}")


def test_a_url_in_a_custom_spans_attributes_is_reduced_wherever_it_sits() -> None:
    def handler() -> None:
        attributes = {"sentry.op": "task", "feed.url": _FEED, "feed.urls": [_FEED], "url.path": f"/icalendar/{_SECRET}.ics"}
        with sentry_sdk.start_span(name="poll feed", attributes=attributes):
            pass

    transport = _serve(handler)
    assert _SECRET.encode() not in sent_bytes(transport)
    attributes = _attributes(_named(transport, "poll feed"))
    assert attributes["feed.url"] == _SAFE_FEED
    assert attributes["feed.urls"] == [_SAFE_FEED]
    assert attributes["url.path"] == "/icalendar/{redacted}.ics"


def test_a_url_set_on_the_requests_own_span_is_reduced() -> None:
    def handler() -> None:
        span = sentry_sdk.get_current_span()
        assert span is not None
        span.set_attribute("feed.url", _FEED)

    transport = _serve(handler)
    assert _SECRET.encode() not in sent_bytes(transport)
    (segment,) = [span for span in _spans(transport) if span["is_segment"]]
    assert _attributes(segment)["feed.url"] == _SAFE_FEED


def test_the_requests_own_url_keeps_its_path_for_the_path_scrubber() -> None:
    (segment,) = [span for span in _spans(_serve(lambda: None)) if span["is_segment"]]
    attributes = _attributes(segment)
    assert attributes["url.full"] == f"http://testserver/orgs/{_ORG}/sync"
    assert attributes["url.path"] == f"/orgs/{_ORG}/sync"


def test_a_span_whose_scrub_failed_withholds_an_apps_own_url_attribute() -> None:
    def handler() -> None:
        attributes = {"sentry.op": "task", "feed.url": _FEED, "feed.urls": [_FEED], "url.path": "/x", "feed.count": 3}
        with sentry_sdk.start_span(name=f"poll {_FEED}", attributes=attributes):
            pass

    transport = _serve(handler, failing_scrub=True)
    assert _SECRET.encode() not in sent_bytes(transport)
    (span,) = [span for span in _spans(transport) if _attributes(span).get("sentry.op") == "task"]
    attributes = _attributes(span)
    assert span["name"] == "[Filtered]"
    assert (attributes["feed.url"], attributes["feed.urls"], attributes["feed.count"]) == ("[Filtered]", ["[Filtered]"], 3)
    assert "url.path" not in attributes


def test_a_hostile_url_in_a_span_name_and_attribute_is_withheld_whole() -> None:
    hostile = "https://a.example.com/%" + "25" * 500_000 + "40x"

    def handler() -> None:
        with sentry_sdk.start_span(name=f"poll {hostile}", attributes={"feed.url": hostile}):
            pass

    transport = _serve(handler)
    attributes = _attributes(_named(transport, "poll https://[Filtered]"))
    assert attributes["feed.url"] == "https://[Filtered]"
