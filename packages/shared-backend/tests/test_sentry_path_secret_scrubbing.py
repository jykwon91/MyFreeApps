"""Secrets embedded in a URL's path stay out of what Sentry is sent.

The real SDK, configured by ``init_sentry`` with the web and httpx integrations, as
production runs it: the app and its routes are built first, Sentry starts in the
lifespan, and the routes with a secret in their path are registered right after.
Then a request is served, to the route shapes the apps use (a calendar feed token, an
invite token under a prefix, a ``:path`` converter), with the app's own ``root_path``
(``/api``, so Sentry's URL holds a prefix the route template doesn't) or none. The
probe token is in nothing that was sent, whichever span or event holds it, while the
route template, the non-secret parameters and the query's names are.
"""

from __future__ import annotations

import logging
from typing import cast
from unittest.mock import patch

import httpx
import pytest
import sentry_sdk
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations import Integration
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Event, SpanJSON

from platform_shared.core.secret_path_registry import register_secret_path_routes
from platform_shared.core.sentry_path_scrubbing import scrub_span_paths
from tests.sentry_capture import CapturingTransport, captured_sentry, sent_bytes, sent_events

_TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_ORG = "0d6f2c1e-6c0b-4f55-9a52-2a3c1f0f7b11"
_SHORT = "en-us"
_logger = logging.getLogger("tests.path_secrets")


@pytest.fixture(autouse=True)
def _no_registered_routes_afterwards() -> None:
    yield
    register_secret_path_routes(FastAPI())


def _integrations() -> list[Integration]:
    return [StarletteIntegration(), FastApiIntegration(), HttpxIntegration()]


def _app(root_path: str) -> FastAPI:
    app = FastAPI(root_path=root_path)
    organizations = APIRouter(prefix="/organizations")

    @app.get("/calendar/{token}.ics")
    def _calendar(token: str) -> None:
        _logger.info("looking up feed %s", token)
        _logger.warning("calendar feed %s refused", token)
        upstream = httpx.Client(transport=httpx.MockTransport(lambda _request: httpx.Response(200)))
        upstream.get("https://upstream.example.com/ping")
        raise RuntimeError(f"feed /calendar/{token}.ics failed")

    @organizations.post("/{org_id}/invites/{token}/accept")
    def _accept(org_id: str, token: str) -> None:
        raise RuntimeError(f"invite {token} for {org_id} failed")

    @app.get("/invites/{token}/info")
    def _info(token: str) -> None:
        raise RuntimeError(f"invite {token} failed")

    @app.get("/files/{secret_path:path}")
    def _files(secret_path: str) -> None:
        raise RuntimeError(f"cannot read {secret_path}")

    @app.get("/languages/{code}")
    def _language(code: str) -> None:
        raise RuntimeError(f"no tutor for {code}")

    app.include_router(organizations)
    return app


def _request(method: str, path: str, *, root_path: str = "", trace: bool = True) -> CapturingTransport:
    app = _app(root_path)  # built before Sentry starts, as in production
    rate = 1.0 if trace else 0.0
    with (
        patch("platform_shared.core.sentry_sampling.TRACE_ROOT_SAMPLE_RATE", rate),
        captured_sentry(sentry_logs=False, extra_integrations=_integrations()) as transport,
    ):
        register_secret_path_routes(app)
        TestClient(app, root_path=root_path, raise_server_exceptions=False).request(method, path)
        sentry_sdk.flush()
    return transport


def _spans(transport: CapturingTransport) -> list[dict[str, object]]:
    return [
        span
        for envelope in transport.envelopes
        for item in envelope.items
        if item.type == "span"
        for span in item.payload.json["items"]
    ]


def _segment_attributes(transport: CapturingTransport) -> dict[str, object]:
    (segment,) = [span for span in _spans(transport) if span["is_segment"]]
    return {name: attribute["value"] for name, attribute in segment["attributes"].items()}


def _error_event(transport: CapturingTransport) -> Event:
    (event,) = [e for e in sent_events(transport) if e["level"] == "error"]
    return event


@pytest.mark.parametrize("root_path", ["", "/api"])
class TestRequestEvent:
    def test_the_calendar_feed_token_is_in_nothing_sent_and_the_url_shows_the_template(self, root_path: str) -> None:
        transport = _request("GET", f"/calendar/{_TOKEN}.ics?x=1", root_path=root_path, trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        assert _error_event(transport)["request"]["url"] == f"http://testserver{root_path}/calendar/{{token}}.ics"

    def test_the_exception_message_and_the_log_line_that_repeat_it_are_scrubbed(self, root_path: str) -> None:
        transport = _request("GET", f"/calendar/{_TOKEN}.ics", root_path=root_path, trace=False)
        assert _error_event(transport)["exception"]["values"][0]["value"] == "feed /calendar/{token}.ics failed"
        (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
        assert logged["logentry"]["formatted"] == "calendar feed {token} refused"
        assert logged["logentry"]["params"] == ["{token}"]

    def test_a_prefixed_router_keeps_the_non_secret_parameter_and_drops_the_token(self, root_path: str) -> None:
        transport = _request("POST", f"/organizations/{_ORG}/invites/{_TOKEN}/accept", root_path=root_path, trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        event = _error_event(transport)
        assert event["request"]["url"] == f"http://testserver{root_path}/organizations/{_ORG}/invites/{{token}}/accept"
        assert event["exception"]["values"][0]["value"] == f"invite {{token}} for {_ORG} failed"

    def test_a_path_converter_parameter_with_slashes_is_scrubbed(self, root_path: str) -> None:
        transport = _request("GET", f"/files/{_TOKEN}/nested/report.pdf", root_path=root_path, trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        assert _error_event(transport)["request"]["url"] == f"http://testserver{root_path}/files/{{secret_path}}"

    def test_a_percent_encoded_value_is_scrubbed_in_its_decoded_spelling_too(self, root_path: str) -> None:
        transport = _request("GET", "/files/tok%3Dvalue%2Bmore-1234.pdf", root_path=root_path, trace=False)
        sent = sent_bytes(transport)
        assert b"tok%3Dvalue" not in sent
        assert b"tok=value+more" not in sent

    def test_a_value_too_short_to_be_a_token_is_left_alone(self, root_path: str) -> None:
        transport = _request("GET", f"/languages/{_SHORT}", root_path=root_path, trace=False)
        event = _error_event(transport)
        assert event["request"]["url"] == f"http://testserver{root_path}/languages/{_SHORT}"
        assert event["exception"]["values"][0]["value"] == f"no tutor for {_SHORT}"


@pytest.mark.parametrize("root_path", ["", "/api"])
class TestTrace:
    def test_no_span_holds_the_token_the_request_span_or_the_calls_it_made(self, root_path: str) -> None:
        transport = _request("GET", f"/calendar/{_TOKEN}.ics?x=1", root_path=root_path)
        assert _TOKEN.encode() not in sent_bytes(transport)
        spans = _spans(transport)
        assert len(spans) > 1
        attributes = _segment_attributes(transport)
        assert attributes["url.path"] == f"{root_path}/calendar/{{token}}.ics"
        assert attributes["url.full"] == f"http://testserver{root_path}/calendar/{{token}}.ics?x=%5BFiltered%5D"

    def test_the_spans_of_a_call_the_request_made_name_the_template(self, root_path: str) -> None:
        transport = _request("GET", f"/calendar/{_TOKEN}.ics", root_path=root_path)
        children = [span for span in _spans(transport) if not span["is_segment"]]
        assert children
        assert {span["attributes"]["sentry.segment.name"]["value"] for span in children} <= {
            f"http://testserver{root_path}/calendar/{{token}}.ics",
            f"{root_path}/calendar/{{token}}.ics",
            "/calendar/{token}.ics",
        }

    def test_a_prefixed_route_span_keeps_the_non_secret_parameter(self, root_path: str) -> None:
        transport = _request("POST", f"/organizations/{_ORG}/invites/{_TOKEN}/accept", root_path=root_path)
        assert _TOKEN.encode() not in sent_bytes(transport)
        assert _segment_attributes(transport)["url.path"] == f"{root_path}/organizations/{_ORG}/invites/{{token}}/accept"

    def test_a_request_the_method_does_not_allow_is_scrubbed(self, root_path: str) -> None:
        transport = _request("DELETE", f"/invites/{_TOKEN}/info", root_path=root_path)
        assert _TOKEN.encode() not in sent_bytes(transport)

    def test_a_trailing_slash_redirect_is_scrubbed(self, root_path: str) -> None:
        transport = _request("GET", f"/invites/{_TOKEN}/info/", root_path=root_path)
        assert _TOKEN.encode() not in sent_bytes(transport)


class TestUnmatchedRequest:
    def test_a_request_no_route_serves_is_sent_without_error(self) -> None:
        transport = _request("GET", "/nowhere/at/all")
        assert _segment_attributes(transport)["http.response.status_code"] == 404


class TestScrubIsNotTheUnregisteredDefault:
    def test_routes_never_registered_leave_the_token_in_what_is_sent(self) -> None:
        """Documents why the lifespan registers the routes: the hooks know no route until it does."""
        app = _app("")
        with captured_sentry(sentry_logs=False, extra_integrations=_integrations()) as transport:
            TestClient(app, raise_server_exceptions=False).get(f"/invites/{_TOKEN}/info")
            sentry_sdk.flush()
        assert _TOKEN.encode() in sent_bytes(transport)


class TestSpanScrubFailure:
    def test_a_failure_drops_the_url_the_name_copied_from_it_and_the_headers(self) -> None:
        register_secret_path_routes(_app(""))
        span = {
            "name": f"http://testserver/invites/{_TOKEN}/info",
            "attributes": {
                "sentry.segment.name": f"http://testserver/invites/{_TOKEN}/info",
                "url.path": f"/invites/{_TOKEN}/info",
                "url.full": f"http://testserver/invites/{_TOKEN}/info",
                "http.request.header.referer": [f"http://testserver/invites/{_TOKEN}/info"],
                "http.request.method": "GET",
            },
        }
        with patch("platform_shared.core.sentry_path_scrubbing._scrub_span", side_effect=ValueError):
            scrubbed = scrub_span_paths(cast(SpanJSON, span), {})
        assert scrubbed["name"] == "[Filtered]"
        assert scrubbed["attributes"] == {"http.request.method": "GET"}
