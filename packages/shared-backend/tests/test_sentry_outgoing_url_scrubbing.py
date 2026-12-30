"""The URL of an outgoing request stays out of what Sentry is sent, in every place it travels.

The real SDK, configured by ``init_sentry`` with the web and httpx integrations, as
production runs it: the app is built first, Sentry starts, then a request is served
whose handler calls an upstream with httpx (a ``MockTransport``, so nothing is
sent), tracing at 100%. The upstream URL is a calendar feed with its secret in the
path, a query holding what a user typed and a fragment, the shape of the iCal import
feeds. The probe values are in nothing that was sent, whichever field holds them,
while the host, the literal path and the query's names are.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Iterator
from unittest.mock import patch

import httpx
import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations import Integration
from sentry_sdk.integrations.fastapi import FastApiIntegration
from sentry_sdk.integrations.httpx import HttpxIntegration
from sentry_sdk.integrations.starlette import StarletteIntegration
from sentry_sdk.types import Event

from platform_shared.core.http_client_logging import HTTP_CLIENT_LOGGER_NAMES
from tests.sentry_capture import (
    CapturingTransport,
    captured_sentry,
    sent_bytes,
    sent_events,
)

_SECRET = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_TERMS = "oncology-nurse-jane-doe"
_FRAGMENT = "applicant-fragment-probe"
_FEED = f"https://www.vrbo.com/icalendar/{_SECRET}.ics?terms={_TERMS}#{_FRAGMENT}"
_SAFE_FEED = "https://www.vrbo.com/icalendar/{redacted}.ics?terms=[Filtered]"
_PROBES = (_SECRET, _TERMS, _FRAGMENT)
_logger = logging.getLogger("tests.outgoing_urls")


@pytest.fixture(autouse=True)
def _restore_log_levels() -> Iterator[None]:
    """An app logs at INFO (``logging.basicConfig``), which is what lets httpx's line through unless it is quieted."""
    names = ("", *HTTP_CLIENT_LOGGER_NAMES)
    saved = {name: logging.getLogger(name).level for name in names}
    logging.getLogger().setLevel(logging.INFO)
    yield
    for name, level in saved.items():
        logging.getLogger(name).setLevel(level)


def _import_feed(client: httpx.Client, url: str) -> None:
    response = client.get(url)
    _logger.warning("feed import failed for %s", url)
    response.raise_for_status()


def _app(handler: Callable[[httpx.Client, str], None], url: str) -> FastAPI:
    app = FastAPI()

    @app.get("/import")
    def _import() -> None:
        client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(404, request=request)))
        handler(client, url)

    return app


def _integrations() -> list[Integration]:
    return [StarletteIntegration(), FastApiIntegration(), HttpxIntegration()]


def _import(
    *,
    httpx_log_level: int | None = None,
    handler: Callable[[httpx.Client, str], None] = _import_feed,
    url: str = _FEED,
) -> CapturingTransport:
    app = _app(handler, url)  # built before Sentry starts, as in production
    with (
        patch("platform_shared.core.sentry_sampling.TRACE_ROOT_SAMPLE_RATE", 1.0),
        captured_sentry(sentry_logs=False, extra_integrations=_integrations()) as transport,
    ):
        if httpx_log_level is not None:
            logging.getLogger("httpx").setLevel(httpx_log_level)
        TestClient(app, raise_server_exceptions=False).get("/import")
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


def _error_event(transport: CapturingTransport) -> Event:
    (event,) = [e for e in sent_events(transport) if e["level"] == "error"]
    return event


def _outgoing_span(transport: CapturingTransport) -> dict[str, object]:
    (span,) = [s for s in _spans(transport) if s["attributes"].get("sentry.op", {}).get("value") == "http.client"]
    return span


def _crumbs(event: Event, category: str) -> list[dict[str, object]]:
    return [c for c in event["breadcrumbs"]["values"] if c.get("category") == category]


@pytest.mark.parametrize("httpx_log_level", [None, logging.INFO])
def test_no_probe_value_is_in_anything_sent(httpx_log_level: int | None) -> None:
    sent = sent_bytes(_import(httpx_log_level=httpx_log_level))
    assert [probe for probe in _PROBES if probe.encode() in sent] == []


def test_the_outgoing_client_span_names_the_host_and_literal_path_only() -> None:
    span = _outgoing_span(_import())
    attributes = {name: attribute["value"] for name, attribute in span["attributes"].items()}
    assert span["name"] == "GET https://www.vrbo.com/icalendar/{redacted}.ics"
    assert attributes["url.full"] == _SAFE_FEED
    assert "url.fragment" not in attributes
    assert attributes["server.address"] != ""


def test_the_http_client_breadcrumb_holds_the_reduced_url_and_no_fragment() -> None:
    (crumb,) = _crumbs(_error_event(_import()), "httplib")
    assert crumb["data"]["url"] == _SAFE_FEED
    assert crumb["data"]["http.response.status_code"] == 404
    assert "http.fragment" not in crumb["data"]


def test_the_exception_text_and_the_log_line_hold_the_reduced_url() -> None:
    transport = _import()
    assert _SAFE_FEED in _error_event(transport)["exception"]["values"][0]["value"]
    (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
    assert logged["logentry"]["formatted"] == f"feed import failed for {_SAFE_FEED}"
    assert logged["logentry"]["params"] == ["[Filtered]"]


def test_httpx_does_not_log_the_request_line_once_sentry_is_initialised() -> None:
    """``init_sentry`` quiets httpx, so its INFO line (and the breadcrumb of it) is never produced."""
    transport = _import()
    assert _crumbs(_error_event(transport), "httpx") == []


def test_an_httpx_log_line_another_logger_produces_is_reduced_in_its_breadcrumb() -> None:
    transport = _import(httpx_log_level=logging.INFO)
    (crumb,) = _crumbs(_error_event(transport), "httpx")
    assert crumb["message"] == f'HTTP Request: GET {_SAFE_FEED} "HTTP/1.1 404 Not Found"'


def test_the_inbound_request_span_keeps_its_own_path() -> None:
    (segment,) = [s for s in _spans(_import()) if s["is_segment"]]
    assert segment["attributes"]["url.path"]["value"] == "/import"


def test_a_secret_passed_as_a_log_parameter_is_not_left_in_the_params() -> None:
    def handler(_client: httpx.Client, _url: str) -> None:
        _logger.warning("feed https://www.vrbo.com/icalendar/%s.ics failed", _SECRET)

    transport = _import(handler=handler)
    (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
    assert logged["logentry"]["formatted"] == "feed https://www.vrbo.com/icalendar/{redacted}.ics failed"
    assert logged["logentry"]["params"] == ["[Filtered]"]
    assert _SECRET.encode() not in sent_bytes(transport)


def test_a_secret_passed_in_a_dict_of_log_parameters_is_not_left_in_the_params() -> None:
    def handler(_client: httpx.Client, _url: str) -> None:
        _logger.warning("feed https://www.vrbo.com/icalendar/%(s)s.ics failed", {"s": _SECRET})

    transport = _import(handler=handler)
    (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
    assert logged["logentry"]["formatted"] == "feed https://www.vrbo.com/icalendar/{redacted}.ics failed"
    assert logged["logentry"]["params"] == {"s": "[Filtered]"}
    assert _SECRET.encode() not in sent_bytes(transport)


def test_a_url_object_passed_as_log_data_is_scrubbed_in_the_breadcrumb() -> None:
    def handler(client: httpx.Client, url: str) -> None:
        _logger.info("polled", extra={"feed": client.get(url).url, "feeds": [httpx.URL(url)]})
        raise RuntimeError("stop")

    transport = _import(handler=handler)
    assert [probe for probe in _PROBES if probe.encode() in sent_bytes(transport)] == []
    (crumb,) = [c for c in _error_event(transport)["breadcrumbs"]["values"] if c.get("message") == "polled"]
    assert _SAFE_FEED.partition("?")[0] in str(crumb["data"])


def test_a_self_hosted_feed_with_a_port_an_email_and_a_key_in_its_query_is_in_nothing_sent() -> None:
    feed = f"https://cal.example.org:8443/feed.ics?user=jane@x.org&key={_SECRET}"
    transport = _import(url=feed)
    assert [probe for probe in ("jane", "x.org", _SECRET) if probe.encode() in sent_bytes(transport)] == []
    assert _outgoing_span(transport)["name"] == "GET https://cal.example.org:8443/feed.ics"
    (crumb,) = _crumbs(_error_event(transport), "httplib")
    assert crumb["data"]["url"] == "https://cal.example.org:8443/feed.ics?user=[Filtered]&key=[Filtered]"


def test_a_mailbox_in_a_calendar_feeds_path_is_in_nothing_sent() -> None:
    feed = "https://calendar.google.com/calendar/ical/jane%40gmail.com/private-3f2a9b7c1d4e5f60718293a4b5c6d7e8/basic.ics"
    transport = _import(url=feed)
    sent = sent_bytes(transport)
    assert [probe for probe in ("jane", "3f2a9b7c1d4e5f6071") if probe.encode() in sent] == []
    assert _outgoing_span(transport)["name"] == "GET https://calendar.google.com/calendar/ical/{redacted}/{redacted}/basic.ics"


def test_a_scheme_relative_feed_url_in_a_log_line_is_in_nothing_sent() -> None:
    def handler(_client: httpx.Client, _url: str) -> None:
        _logger.warning("feed //www.vrbo.com/icalendar/%s.ics?terms=%s failed", _SECRET, _TERMS)

    transport = _import(handler=handler)
    assert [probe for probe in _PROBES if probe.encode() in sent_bytes(transport)] == []
    (logged,) = [e for e in sent_events(transport) if e["level"] == "warning"]
    assert logged["logentry"]["formatted"] == "feed //www.vrbo.com/icalendar/{redacted}.ics?terms=[Filtered] failed"


def test_a_mailbox_encoded_twice_in_a_feeds_path_is_in_nothing_sent() -> None:
    transport = _import(url="https://calendar.google.com/calendar/ical/jane%2540gmail.com/public/basic.ics")
    assert b"jane" not in sent_bytes(transport)
    assert _outgoing_span(transport)["name"] == "GET https://calendar.google.com/calendar/ical/{redacted}/public/basic.ics"
