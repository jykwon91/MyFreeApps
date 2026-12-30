"""Sentry hooks that keep secrets embedded in a URL's path out of Sentry.

A capability link carries its secret in the path: a calendar feed
(``/calendar/{token}.ics``), an invite (``/invites/{token}/accept``), a shared
page. ``data_collection``'s ``url_query_params`` filters query values only, so an
event's ``request.url`` and a request span's ``url.path`` and ``url.full`` held
the token whole, and so did any log line or exception message that repeated it.

Both hooks read the route template Sentry's web integrations name the request
with (``/calendar/{token}.ics``, source ``route``), match it against the path
the request used, and take the value of each parameter whose name looks secret
(``sentry_constants.SECRET_PATH_PARAM_TERMS``). Every string of the event, or of
the span's attributes, then has that value, in each spelling, replaced by the
parameter's placeholder (``{token}``). A new route is covered by naming its
parameter ``token``, ``secret``, ``key``...; nothing is listed per app, and
``platform_shared.testing.secret_path_routes`` fails an app whose routes it
doesn't cover.

A request that matched no route has no template to read, so its path is sent as
it was. A span other than the request's own isn't rewritten either: it carries
no route.
"""

from __future__ import annotations

import sys
from urllib.parse import urlsplit

from sentry_sdk.types import Event, Hint, SpanJSON
from sentry_sdk.utils import capture_internal_exception

from platform_shared.core.route_template import secret_path_values, spellings
from platform_shared.core.string_replacement import replace_in_strings

_ROUTE_SOURCE = "route"
_URL_ATTRIBUTES = ("url.path", "url.full", "http.target", "http.url")


def _placeholders(values: dict[str, str]) -> dict[str, str]:
    """Each spelling of each secret value, mapped to its parameter's placeholder."""
    replacements = {
        spelling: f"{{{name}}}" for name, value in values.items() for spelling in spellings(value)
    }
    return dict(sorted(replacements.items(), key=lambda item: len(item[0]), reverse=True))


def scrub_event_paths(event: Event, _hint: Hint) -> Event:
    """``before_send``: an event whose request URL and text hold no secret path value."""
    request = event.get("request")
    transaction_info = event.get("transaction_info")
    if not isinstance(request, dict) or not isinstance(transaction_info, dict):
        return event
    template = event.get("transaction")
    url = request.get("url")
    if transaction_info.get("source") != _ROUTE_SOURCE or not isinstance(template, str):
        return event
    if not isinstance(url, str):
        return event
    values = secret_path_values(template, urlsplit(url).path)
    if values:
        replace_in_strings(event, _placeholders(values))
    return event


def _attribute(span: SpanJSON, name: str) -> object:
    """A span attribute's value; the hook gets the values as set, not their typed wire form."""
    return span.get("attributes", {}).get(name)


def scrub_span_paths(span: SpanJSON, _hint: Hint) -> SpanJSON:
    """``before_send_span``: a request span whose URL attributes and text hold no secret path value.

    Sentry keeps the span as it was if this raises, so a failure drops the URL
    attributes instead.
    """
    try:
        _scrub_request_span(span)
    except Exception:
        capture_internal_exception(sys.exc_info())
        attributes = span.get("attributes", {})
        for name in _URL_ATTRIBUTES:
            attributes.pop(name, None)
    return span


def _scrub_request_span(span: SpanJSON) -> None:
    if _attribute(span, "sentry.segment.name.source") != _ROUTE_SOURCE:
        return
    path = _attribute(span, "url.path")
    if not isinstance(path, str):
        return
    values = secret_path_values(span["name"], path)
    if values:
        replace_in_strings(span["attributes"], _placeholders(values))


__all__ = ["scrub_event_paths", "scrub_span_paths"]
