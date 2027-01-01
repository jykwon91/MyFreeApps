"""Sentry hooks that keep the secrets and user input in URLs out of Sentry.

``data_collection``'s ``url_query_params`` filters the query values of the fields the
SDK owns, and ``sentry_path_scrubbing`` the paths of this app's own routes. Neither
reaches a URL the app *called* or a URL written into text. These hooks do, with the
rule of ``url_text_scrubbing``:

- ``scrub_breadcrumb_urls``: every URL in a breadcrumb's message and data (httpx's
  ``HTTP Request:`` line, the HTTP client's ``url``), and its fragment fields;
- ``scrub_span_urls``: the name and attributes of every span (an outgoing request's is
  named ``GET https://host/path``; an app's own may be ``poll https://...``) and its
  fragment. An inbound request's own URL is left to ``sentry_path_scrubbing``;
- ``scrub_event_urls`` and ``scrub_log_urls``: every URL in an event or a Sentry log,
  which catches ``raise_for_status``'s exception text and a log line that formats a
  URL. The incoming request's own URL is left to ``sentry_path_scrubbing``, and
  breadcrumbs to their own hook.

Each hook call shares one budget of per-URL work across all its strings
(``url_scrubber_for_one_call``), so its cost on the event loop is bounded however the caller
splits its URLs between headers, breadcrumbs or messages.

Each runs after the other scrubbers: it only removes text, so it can't bring back what
they took out, and what they re-format from a log record is covered too.
"""

from __future__ import annotations

import sys
from collections.abc import MutableMapping
from typing import TypeVar

from sentry_sdk.types import Breadcrumb, BreadcrumbHint, Event, Hint, Log, SpanJSON
from sentry_sdk.utils import capture_internal_exception, safe_repr

from platform_shared.core.sentry_constants import (
    INBOUND_REQUEST_SPAN_OPS,
    INBOUND_REQUEST_URL_ATTRIBUTE,
    UNSCRUBBED_EVENT_FIELDS,
    URL_FILTERED_VALUE,
    URL_FRAGMENT_KEYS,
    URL_PATH_SPAN_ATTRIBUTES,
    URL_REPR_MAX_LENGTH,
    URL_TEXT_MAX_LENGTH,
    URL_TRUNCATED_MARKER,
)
from platform_shared.core.sentry_span_failsafe import withhold_span_urls
from platform_shared.core.string_replacement import map_strings
from platform_shared.core.url_text_scrubbing import (
    scrub_path,
    url_scrubber_for_one_call,
)

_Value = TypeVar("_Value")
_EVENT_FIELDS_SCRUBBED_ELSEWHERE = UNSCRUBBED_EVENT_FIELDS | {"request", "breadcrumbs"}


def _drop_fragments(mapping: MutableMapping[str, _Value]) -> None:
    for key in URL_FRAGMENT_KEYS:
        mapping.pop(key, None)


def _as_scrubbable(value: object) -> object:
    """``value`` with every leaf that isn't JSON-shaped (a ``URL`` object, an exception, a path)
    as its ``safe_repr``, which is what the SDK would send, so its text can be scrubbed.

    Sentry serialises a breadcrumb after the hook, so an object put in ``extra=`` would
    otherwise go out as ``URL('https://...')`` with nothing having read it. A ``datetime``
    therefore goes out as ``datetime.datetime(...)``, not ISO text, and a repr longer than
    ``URL_REPR_MAX_LENGTH`` is cut, which keeps a huge object from costing a scan of all of it.
    """
    if isinstance(value, dict):
        return {key: _as_scrubbable(item) for key, item in value.items()}
    if isinstance(value, (list, tuple, set, frozenset)):
        return [_as_scrubbable(item) for item in value]
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    text = safe_repr(value)
    return text if len(text) <= URL_REPR_MAX_LENGTH else f"{text[:URL_REPR_MAX_LENGTH]} {URL_TRUNCATED_MARKER}"


def scrub_breadcrumb_urls(crumb: Breadcrumb, _hint: BreadcrumbHint) -> Breadcrumb | None:
    """``before_breadcrumb``: the breadcrumb with its URLs reduced, or None, which drops it, if that failed."""
    try:
        data = crumb.get("data")
        if isinstance(data, dict):
            _drop_fragments(data)
        if "data" in crumb:
            crumb["data"] = _as_scrubbable(crumb["data"])
        map_strings(crumb, url_scrubber_for_one_call())
    except Exception:
        capture_internal_exception(sys.exc_info())
        return None
    return crumb


def _withheld(params: object) -> object:
    """``params`` with every value ``[Filtered]``: a list's, or a dict's (a ``%(name)s`` message), keeping the keys."""
    if isinstance(params, dict):
        return dict.fromkeys(params, URL_FILTERED_VALUE)
    if isinstance(params, list):
        return [URL_FILTERED_VALUE] * len(params)
    return params


def scrub_event_urls(event: Event, _hint: Hint) -> Event:
    """``before_send``: an event with the URLs in its text reduced.

    A log record's ``params`` are the values the message was formatted from: when reducing
    the URLs in the formatted message changed it, a parameter may have been (part of) a
    secret in a URL, so each is withheld, as the message no longer names them.
    """
    logentry = event.get("logentry")
    formatted = logentry.get("formatted") if isinstance(logentry, dict) else None
    scrub = url_scrubber_for_one_call()
    for field in list(event):
        if field not in _EVENT_FIELDS_SCRUBBED_ELSEWHERE:
            event[field] = map_strings(event[field], scrub)  # type: ignore[literal-required]
    if isinstance(logentry, dict) and logentry.get("formatted") != formatted:
        logentry["params"] = _withheld(logentry.get("params"))
    return event


def scrub_log_urls(log: Log, _hint: Hint) -> Log:
    """``before_send_log``: a Sentry log with the URLs in it reduced."""
    map_strings(log, url_scrubber_for_one_call())
    return log


def scrub_span_urls(span: SpanJSON, _hint: Hint) -> SpanJSON:
    """``before_send_span``: a span with no URL fragment, and the URLs in its name and attributes reduced.

    Every span: an outgoing request's (``GET https://host/path``) and one an app starts around
    a URL (``poll https://...``) alike. Only an inbound request's own URL is kept, for
    ``sentry_path_scrubbing``. Sentry keeps the span as it was if this raises, so a failure
    drops what holds a URL instead.
    """
    try:
        attributes = span.get("attributes", {})
        _drop_fragments(attributes)
        scrub = url_scrubber_for_one_call()
        span["name"] = scrub(span["name"])
        own_url: dict[str, object] = {}
        if attributes.get("sentry.op") in INBOUND_REQUEST_SPAN_OPS:
            if INBOUND_REQUEST_URL_ATTRIBUTE in attributes:
                own_url[INBOUND_REQUEST_URL_ATTRIBUTE] = attributes.pop(INBOUND_REQUEST_URL_ATTRIBUTE)
        else:
            for name in URL_PATH_SPAN_ATTRIBUTES:
                if isinstance(path := attributes.get(name), str):
                    attributes[name] = scrub_path(path) if len(path) <= URL_TEXT_MAX_LENGTH else URL_FILTERED_VALUE
        span["attributes"] = {**map_strings(attributes, scrub), **own_url}  # type: ignore[typeddict-item]
    except Exception:
        capture_internal_exception(sys.exc_info())
        withhold_span_urls(span)
    return span


__all__ = ["scrub_breadcrumb_urls", "scrub_event_urls", "scrub_log_urls", "scrub_span_urls"]
