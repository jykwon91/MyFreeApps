"""Sentry hooks that keep secrets embedded in a URL's path out of Sentry.

A capability link carries its secret in the path: a calendar feed
(``/calendar/{token}.ics``), an invite (``/invites/{token}/accept``), a shared
page. ``data_collection``'s ``url_query_params`` filters query values only, so an
event's ``request.url``, a request span's ``url.path`` and ``url.full``, the name
every span of the request copies from it, and any log line, breadcrumb or exception
message that repeated the value reached Sentry whole.

The routes with a secret in their path are registered at boot
(``secret_path_registry``), a parameter being secret by its name
(``sentry_constants.SECRET_PATH_PARAM_TERMS``). Nothing is listed per app: a new
route is covered by naming its parameter ``token``, ``secret``, ``key``...
(``platform_shared.testing.secret_path_routes`` fails an app it doesn't cover).

- Every string and key of an event, and of a span's name and attributes, has the
  secret of each registered route's path in it replaced by the parameter's
  placeholder (``/calendar/{token}.ics``), wherever it sits: the URL, a span name,
  an access-log breadcrumb. The route is found in the text, whatever the URL puts
  before it (a host, the app's ``root_path``).
- The value itself, read from the request's URL, is also replaced in the rest of
  an event, which catches a log line or an exception message that repeats it
  with no URL around it. Fields naming the deployment (environment, server_name,
  release) are left out.

A token Sentry cut short at its string limit leaves a prefix that is no longer a
whole value: the route pattern still replaces it in a URL, but not in free text.
"""

from __future__ import annotations

import sys
from collections.abc import Callable

from sentry_sdk.types import Event, Hint, SpanJSON
from sentry_sdk.utils import capture_internal_exception

from platform_shared.core.secret_path_registry import (
    redact_paths,
    registered_pattern_count,
    secret_values,
    value_replacements,
)
from platform_shared.core.sentry_constants import UNSCRUBBED_EVENT_FIELDS
from platform_shared.core.string_replacement import map_strings

_FAILED_SPAN_NAME = "[Filtered]"
# What a span whose scrub failed keeps nothing of: the URL, the name copied from it,
# the request's headers (the Referer holds a page's URL).
_UNSAFE_ATTRIBUTE_PREFIXES = ("url.", "http.request.header.", "http.url", "http.target", "http.route", "sentry.segment.name")


def _rewriter(url: object) -> Callable[[str], str]:
    """The rewrite for a payload of the request ``url``: its routes' paths, and its secret values."""
    replacements = value_replacements(secret_values(url)) if isinstance(url, str) else {}

    def rewrite(text: str) -> str:
        for needle, placeholder in replacements.items():
            text = text.replace(needle, placeholder)
        return redact_paths(text)

    return rewrite


def scrub_event_paths(event: Event, _hint: Hint) -> Event:
    """``before_send``: an event with no secret path value in it."""
    if not registered_pattern_count():
        return event
    request = event.get("request")
    url = request.get("url") if isinstance(request, dict) else None
    rewrite = _rewriter(url)
    for field in list(event):
        if field not in UNSCRUBBED_EVENT_FIELDS:
            event[field] = map_strings(event[field], rewrite)  # type: ignore[literal-required]
    return event


def scrub_span_paths(span: SpanJSON, _hint: Hint) -> SpanJSON:
    """``before_send_span``: a span with no secret path value in its name or attributes.

    Sentry keeps the span as it was if this raises, so a failure drops what holds a URL
    or a copy of one instead.
    """
    try:
        _scrub_span(span)
    except Exception:
        capture_internal_exception(sys.exc_info())
        span["name"] = _FAILED_SPAN_NAME
        attributes = span.get("attributes", {})
        for name in [name for name in attributes if name.startswith(_UNSAFE_ATTRIBUTE_PREFIXES)]:
            del attributes[name]
    return span


def _scrub_span(span: SpanJSON) -> None:
    if not registered_pattern_count():
        return
    attributes = span.get("attributes", {})
    path = attributes.get("url.path")
    rewrite = _rewriter(path)
    span["name"] = rewrite(span["name"])
    span["attributes"] = map_strings(attributes, rewrite)  # type: ignore[typeddict-item]


__all__ = ["scrub_event_paths", "scrub_span_paths"]
