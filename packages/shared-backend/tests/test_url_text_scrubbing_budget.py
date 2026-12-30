"""The URL scrub's work is bounded per string, not only per URL.

``before_send_span`` runs on the request's event loop and reads every attribute of the inbound
span, its headers included. A signed-out caller can send a megabyte-long header packed with URLs
each just under the per-URL caps: reduced one by one, they would hold the loop for a third of a
second. Past ``URL_TEXT_MAX_LENGTH`` every URL is withheld in one pass instead, and the text
around them is kept.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from unittest.mock import patch

import pytest
from sentry_sdk.types import SpanJSON

from platform_shared.core import url_text_scrubbing
from platform_shared.core.observability import _before_send_span
from platform_shared.core.sentry_constants import URL_TEXT_MAX_LENGTH
from platform_shared.core.url_text_scrubbing import scrub_urls_in_text

_SECRET = "Zk3mQ9vTn2LpX7wRb4HsYa8D"
_MEGABYTE = 1_000_000
# Measured at 3-41 ms per megabyte; the guard only catches a return of per-URL work (150-300 ms).
_GENEROUS_BOUND_SECONDS = 0.5


def _repeated(unit: str) -> str:
    return unit * (_MEGABYTE // len(unit))


_PACKED_HEADERS: dict[str, Callable[[], str]] = {
    "16 KB URLs of 8-round segments": lambda: _repeated(f"http://h.io/{_SECRET}" + "/%2525252525252540" * 900 + " "),
    "scheme-relative 16 KB URLs": lambda: _repeated(f"-//h.io/{_SECRET}/" + "a/" * 7980 + " "),
    "absolute 16 KB URLs": lambda: _repeated(f"http://h.io/{_SECRET}/" + "a/" * 8170 + " "),
    "short scheme-relative URLs": lambda: _repeated(f"-//a.b/{_SECRET} "),
}


@pytest.mark.parametrize("make_header", list(_PACKED_HEADERS.values()), ids=list(_PACKED_HEADERS))
def test_a_megabyte_header_packed_with_urls_is_withheld_in_one_pass(make_header: Callable[[], str]) -> None:
    header = make_header()
    span = {
        "name": "GET /health",
        "attributes": {"sentry.op": "http.server", "url.full": "http://x/health", "http.request.header.x-request-source": [header]},
    }
    with patch.object(url_text_scrubbing, "scrub_url", wraps=url_text_scrubbing.scrub_url) as per_url:
        started = time.process_time()
        scrubbed = _before_send_span(span, {})  # type: ignore[arg-type]
        elapsed = time.process_time() - started
    (value,) = scrubbed["attributes"]["http.request.header.x-request-source"]
    assert _SECRET not in value
    assert "%25" not in value
    assert per_url.call_count == 0
    assert elapsed < _GENEROUS_BOUND_SECONDS


def test_long_text_keeps_what_is_not_a_url() -> None:
    frame = 'File "/app/app/services/feed_service.py", line 42, in poll\n    raise FeedError(url)\n'
    trace = frame * (URL_TEXT_MAX_LENGTH // len(frame) + 1)
    text = f"{trace}FeedError: https://www.vrbo.com/icalendar/{_SECRET}.ics?terms=nurse failed"
    assert scrub_urls_in_text(text) == f"{trace}FeedError: https://[Filtered] failed"


def test_text_at_the_budget_is_still_reduced_url_by_url() -> None:
    url = f"https://www.vrbo.com/icalendar/{_SECRET}.ics"
    text = url + " " + "x" * (URL_TEXT_MAX_LENGTH - len(url) - 1)
    assert scrub_urls_in_text(text).startswith("https://www.vrbo.com/icalendar/{redacted}.ics ")


def test_a_span_attribute_over_the_budget_is_withheld_through_the_hook() -> None:
    attribute = f"poll https://feeds.example.com/{_SECRET}.ics " + "y" * URL_TEXT_MAX_LENGTH
    span: SpanJSON = {"name": "poll", "attributes": {"sentry.op": "task", "feed.note": attribute}}  # type: ignore[typeddict-item]
    scrubbed = _before_send_span(span, {})
    assert scrubbed["attributes"]["feed.note"].startswith("poll https://[Filtered] y")
