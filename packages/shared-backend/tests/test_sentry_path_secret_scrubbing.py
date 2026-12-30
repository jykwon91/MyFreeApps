"""Secrets embedded in a URL's path stay out of what Sentry is sent.

The real SDK, configured by ``init_sentry`` with the web and httpx integrations,
serves the route shapes the apps use (a calendar feed token, an invite token under
a prefix, a ``:path`` converter) and sends the events and the trace the request
makes. The probe token is in nothing that was sent, while the route template, the
non-secret parameters and the query's names are.
"""

from __future__ import annotations

import logging
from typing import cast
from unittest.mock import patch

import sentry_sdk
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations import Integration
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Event, SpanJSON

from platform_shared.core.sentry_path_scrubbing import scrub_span_paths

from tests.sentry_capture import CapturingTransport, captured_sentry, sent_bytes, sent_events

_TOKEN = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_ORG = "0d6f2c1e-6c0b-4f55-9a52-2a3c1f0f7b11"
_SHORT = "en-us"
_logger = logging.getLogger("tests.path_secrets")


def _integrations() -> list[Integration]:
    return [StarletteIntegration(), FastApiIntegration(), HttpxIntegration()]


def _app() -> FastAPI:
    app = FastAPI()
    organizations = APIRouter(prefix="/organizations")

    @app.get("/calendar/{token}.ics")
    def _calendar(token: str) -> None:
        _logger.warning("calendar feed %s refused", token)
        raise RuntimeError(f"feed /calendar/{token}.ics failed")

    @organizations.post("/{org_id}/invites/{token}/accept")
    def _accept(org_id: str, token: str) -> None:
        raise RuntimeError(f"invite {token} for {org_id} failed")

    @app.get("/files/{secret_path:path}")
    def _files(secret_path: str) -> None:
        raise RuntimeError(f"cannot read {secret_path}")

    @app.get("/languages/{code}")
    def _language(code: str) -> None:
        raise RuntimeError(f"no tutor for {code}")

    app.include_router(organizations)
    return app


def _get(path: str, *, trace: bool) -> CapturingTransport:
    rate = 1.0 if trace else 0.0
    with (
        patch("platform_shared.core.sentry_sampling.TRACE_ROOT_SAMPLE_RATE", rate),
        captured_sentry(sentry_logs=False, extra_integrations=_integrations()) as transport,
    ):
        client = TestClient(_app(), raise_server_exceptions=False)
        if path.startswith("/organizations"):
            client.post(path)
        else:
            client.get(path)
        sentry_sdk.flush()
    return transport


def _span_attributes(transport: CapturingTransport) -> dict[str, object]:
    (segment,) = [
        span
        for envelope in transport.envelopes
        for item in envelope.items
        if item.type == "span"
        for span in item.payload.json["items"]
        if span["is_segment"]
    ]
    return {name: attribute["value"] for name, attribute in segment["attributes"].items()}


def _error_event(transport: CapturingTransport) -> Event:
    (event,) = [e for e in sent_events(transport) if e["level"] == "error"]
    return event


class TestRequestEvent:
    def test_the_calendar_feed_token_is_not_sent_and_the_url_shows_the_template(self) -> None:
        transport = _get(f"/calendar/{_TOKEN}.ics?x=1", trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        event = _error_event(transport)
        assert event["request"]["url"] == "http://testserver/calendar/{token}.ics"
        assert event["transaction"] == "/calendar/{token}.ics"

    def test_the_exception_message_and_the_log_line_that_repeat_it_are_scrubbed(self) -> None:
        transport = _get(f"/calendar/{_TOKEN}.ics", trace=False)
        assert _error_event(transport)["exception"]["values"][0]["value"] == "feed /calendar/{token}.ics failed"
        (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
        assert logged["logentry"]["formatted"] == "calendar feed {token} refused"
        assert logged["logentry"]["params"] == ["{token}"]

    def test_a_prefixed_router_keeps_the_non_secret_parameter_and_drops_the_token(self) -> None:
        transport = _get(f"/organizations/{_ORG}/invites/{_TOKEN}/accept", trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        event = _error_event(transport)
        assert event["request"]["url"] == f"http://testserver/organizations/{_ORG}/invites/{{token}}/accept"
        assert event["exception"]["values"][0]["value"] == f"invite {{token}} for {_ORG} failed"

    def test_a_path_converter_parameter_with_slashes_is_scrubbed(self) -> None:
        transport = _get(f"/files/{_TOKEN}/nested/report.pdf", trace=False)
        assert _TOKEN.encode() not in sent_bytes(transport)
        assert _error_event(transport)["request"]["url"] == "http://testserver/files/{secret_path}"

    def test_a_percent_encoded_value_is_scrubbed_in_its_decoded_spelling_too(self) -> None:
        transport = _get("/files/secret%20file%20name.pdf", trace=False)
        sent = sent_bytes(transport)
        assert b"secret%20file%20name" not in sent
        assert b"secret file name" not in sent

    def test_a_value_too_short_to_be_a_token_is_left_alone(self) -> None:
        transport = _get(f"/languages/{_SHORT}", trace=False)
        event = _error_event(transport)
        assert event["request"]["url"] == f"http://testserver/languages/{_SHORT}"
        assert event["exception"]["values"][0]["value"] == f"no tutor for {_SHORT}"


class TestRequestSpan:
    def test_the_segment_span_holds_the_template_not_the_token(self) -> None:
        transport = _get(f"/calendar/{_TOKEN}.ics?x=1", trace=True)
        assert _TOKEN.encode() not in sent_bytes(transport)
        attributes = _span_attributes(transport)
        assert attributes["url.path"] == "/calendar/{token}.ics"
        assert attributes["url.full"] == "http://testserver/calendar/{token}.ics?x=%5BFiltered%5D"

    def test_a_prefixed_route_span_keeps_the_non_secret_parameter(self) -> None:
        transport = _get(f"/organizations/{_ORG}/invites/{_TOKEN}/accept", trace=True)
        assert _TOKEN.encode() not in sent_bytes(transport)
        assert _span_attributes(transport)["url.path"] == f"/organizations/{_ORG}/invites/{{token}}/accept"


class TestUnmatchedRequest:
    def test_a_request_no_route_serves_is_sent_without_error(self) -> None:
        transport = _get("/nowhere/at/all", trace=True)
        assert _span_attributes(transport)["http.response.status_code"] == 404


class TestSpanScrubFailure:
    def test_a_failure_drops_the_url_attributes_rather_than_leaving_them(self) -> None:
        span = {
            "name": "/calendar/{token}.ics",
            "attributes": {
                "sentry.segment.name.source": "route",
                "url.path": f"/calendar/{_TOKEN}.ics",
                "url.full": f"http://testserver/calendar/{_TOKEN}.ics",
                "http.request.method": "GET",
            },
        }
        with patch("platform_shared.core.sentry_path_scrubbing.secret_path_values", side_effect=ValueError):
            scrubbed = scrub_span_paths(cast(SpanJSON, span), {})
        assert scrubbed["attributes"] == {
            "sentry.segment.name.source": "route",
            "http.request.method": "GET",
        }
