"""The URL scrub's work is bounded per hook call, not only per URL or per string.

``before_send_span`` runs on the request's event loop and reads every attribute of the inbound
span, its headers included. A signed-out caller can send a megabyte-long header packed with URLs
each just under the per-URL caps, or sixteen headers of 64 KB each: reduced one by one, they would
hold the loop for a third of a second. Past ``URL_TEXT_MAX_LENGTH`` in one string, or
``URL_SCRUB_BUDGET_PER_CALL`` across one call's strings, every URL is withheld in one pass instead,
and the text around them is kept.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from unittest.mock import patch

import pytest
from sentry_sdk.types import SpanJSON

from platform_shared.core import url_text_scrubbing
from platform_shared.core.observability import (
    _before_breadcrumb,
    _before_send,
    _before_send_log,
    _before_send_span,
)
from platform_shared.core.sentry_constants import (
    URL_SCAN_BUDGET_PER_CALL,
    URL_SCRUB_BUDGET_PER_CALL,
    URL_TEXT_MAX_LENGTH,
)
from platform_shared.core.url_text_scrubbing import (
    url_scrubber_for_one_call,
)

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
    assert url_scrubber_for_one_call()(text) == f"{trace}FeedError: https://[Filtered] failed"


def test_text_at_the_budget_is_still_reduced_url_by_url() -> None:
    url = f"https://www.vrbo.com/icalendar/{_SECRET}.ics"
    text = url + " " + "x" * (URL_TEXT_MAX_LENGTH - len(url) - 1)
    assert url_scrubber_for_one_call()(text).startswith("https://www.vrbo.com/icalendar/{redacted}.ics ")


def test_a_span_attribute_over_the_budget_is_withheld_through_the_hook() -> None:
    attribute = f"poll https://feeds.example.com/{_SECRET}.ics " + "y" * URL_TEXT_MAX_LENGTH
    span: SpanJSON = {"name": "poll", "attributes": {"sentry.op": "task", "feed.note": attribute}}  # type: ignore[typeddict-item]
    scrubbed = _before_send_span(span, {})
    assert scrubbed["attributes"]["feed.note"].startswith("poll https://[Filtered] y")


_HEADERS_PER_SPAN = 16


def _filled(unit: str) -> str:
    """``unit`` repeated to exactly ``URL_TEXT_MAX_LENGTH`` characters: just within one string's limit."""
    return (unit * (URL_TEXT_MAX_LENGTH // len(unit) + 1))[:URL_TEXT_MAX_LENGTH]


_PACKED_STRINGS: dict[str, str] = {
    "16 KB URLs of 8-round segments": _filled(f"http://h.io/{_SECRET}" + "/%2525252525252540" * 900 + " "),
    "16 KB URLs of 8-round query names": _filled(f"http://h.io/{_SECRET}?" + "%2525252525252540=1&" * 800 + " "),
    "scheme-relative 16 KB URLs": _filled(f"-//h.io/{_SECRET}/" + "a/" * 7980 + " "),
    "short scheme-relative URLs": _filled(f"-//a.b/{_SECRET} "),
}


@contextmanager
def _per_url_work() -> Iterator[list[int]]:
    """The length of each URL reduced one by one, while the block runs."""
    lengths: list[int] = []

    def counting(url: str) -> str:
        lengths.append(len(url))
        return real(url)

    real = url_text_scrubbing.scrub_url
    with patch.object(url_text_scrubbing, "scrub_url", counting):
        yield lengths


def _assert_bounded(lengths: list[int], elapsed: float, sent: str) -> None:
    assert _SECRET not in sent
    assert sum(lengths) <= URL_SCRUB_BUDGET_PER_CALL
    assert elapsed < _GENEROUS_BOUND_SECONDS


@pytest.mark.parametrize("packed", list(_PACKED_STRINGS.values()), ids=list(_PACKED_STRINGS))
def test_a_span_with_many_headers_each_packed_with_urls_shares_one_budget(packed: str) -> None:
    headers = {f"http.request.header.x-h{i}": [packed] for i in range(_HEADERS_PER_SPAN)}
    span = {"name": "GET /health", "attributes": {"sentry.op": "http.server", "url.full": "http://x/health", **headers}}
    with _per_url_work() as lengths:
        started = time.process_time()
        scrubbed = _before_send_span(span, {})  # type: ignore[arg-type]
        elapsed = time.process_time() - started
    _assert_bounded(lengths, elapsed, repr(scrubbed))


@pytest.mark.parametrize("packed", list(_PACKED_STRINGS.values()), ids=list(_PACKED_STRINGS))
def test_an_event_with_many_strings_each_packed_with_urls_shares_one_budget(packed: str) -> None:
    event = {
        "message": packed,
        "extra": {f"feed{i}": packed for i in range(_HEADERS_PER_SPAN)},
        "contexts": {"feeds": {"urls": [packed, packed]}},
    }
    with _per_url_work() as lengths:
        started = time.process_time()
        scrubbed = _before_send(event, {})  # type: ignore[arg-type]
        elapsed = time.process_time() - started
    _assert_bounded(lengths, elapsed, repr(scrubbed))


@pytest.mark.parametrize("packed", list(_PACKED_STRINGS.values()), ids=list(_PACKED_STRINGS))
def test_a_breadcrumb_and_a_log_with_many_strings_packed_with_urls_share_one_budget(packed: str) -> None:
    crumb = {"message": packed, "data": {f"feed{i}": packed for i in range(_HEADERS_PER_SPAN)}}
    log = {"body": packed, "attributes": {f"feed{i}": packed for i in range(_HEADERS_PER_SPAN)}}
    for hook, payload in ((_before_breadcrumb, crumb), (_before_send_log, log)):
        with _per_url_work() as lengths:
            started = time.process_time()
            scrubbed = hook(payload, {})  # type: ignore[operator]
            elapsed = time.process_time() - started
        _assert_bounded(lengths, elapsed, repr(scrubbed))


def test_within_budget_every_string_of_a_call_is_reduced_url_by_url() -> None:
    scrub = url_scrubber_for_one_call()
    feeds = [f"https://www.vrbo.com/icalendar/{_SECRET}{i}.ics?terms=nurse" for i in range(50)]
    assert [scrub(feed) for feed in feeds] == [url_scrubber_for_one_call()(feed) for feed in feeds]
    assert scrub(feeds[0]) == "https://www.vrbo.com/icalendar/{redacted}.ics?terms=[Filtered]"


def test_past_the_budget_later_strings_are_withheld_whole() -> None:
    scrub = url_scrubber_for_one_call()
    scrub(_filled("https://h.io/" + "a/" * 8000 + " "))
    assert scrub(f"then https://www.vrbo.com/icalendar/{_SECRET}.ics failed") == "then https://[Filtered] failed"


def test_past_the_scan_budget_a_string_holding_a_url_is_withheld_whole_and_others_are_kept() -> None:
    scrub = url_scrubber_for_one_call()
    filler = _filled("-//a.b ")
    for _ in range(URL_SCAN_BUDGET_PER_CALL // len(filler)):
        scrub(filler)
    assert scrub(f"feed https://www.vrbo.com/icalendar/{_SECRET}.ics failed") == "[Filtered]"
    assert scrub("no link here " * 10_000) == "no link here " * 10_000
