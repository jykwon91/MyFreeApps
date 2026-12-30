"""Reduce the URLs in a piece of text to what is safe to keep.

An outgoing request's URL reaches Sentry in a breadcrumb (httpx's ``HTTP Request:
GET <url>`` log line, the HTTP client's ``url``), in the name and attributes of the
client span, in the text of ``raise_for_status``'s exception and in any log line that
formats one. Each part can hold what a user typed or a secret: a calendar feed keeps
its secret in the path (``/icalendar/<secret>.ics``), a search keeps its terms in the
query, a pasted link keeps anything in the fragment, an address may carry
``user:password@``.

A URL becomes ``scheme://host[:port]/path?name=[Filtered]``:

- the host and the path's literal segments stay, so the report still says which
  service and endpoint failed;
- a path segment that looks like a capability token is replaced by ``{redacted}``
  (see ``is_token_like``): the rule reads the segment, not the host, so a feed on a
  host nobody listed is covered;
- every query value is ``[Filtered]``, as the SDK's ``url_query_params`` already does
  for the fields it owns (it can't reach a message that repeats the URL);
- the fragment and the credentials are dropped.

Where the real path is worth having (an API whose ids you want to see), call
``register_exact_path_hosts`` at boot: the path of a URL on a registered host stays as
it is. Its query and fragment are still scrubbed.

A token shorter than ``URL_MIXED_TOKEN_MIN_LENGTH``, or one a path's other characters
disguise as a word, isn't recognised; a secret of that kind belongs in a route
parameter named ``token``, ``secret``... (see ``secret_path_registry``) or in a header.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from urllib.parse import urlsplit

from platform_shared.core.sentry_constants import (
    URL_FILTERED_VALUE,
    URL_MIXED_TOKEN_MIN_LENGTH,
    URL_REDACTED_SEGMENT,
    URL_TOKEN_MIN_LENGTH,
)

_URL = re.compile(r"https?://[^\s'\"<>`]+", re.IGNORECASE)
# What ends a sentence or closes a bracket around a URL, not the URL.
_TRAILING = ".,;:!?)"
_TOKEN_CHARACTERS = re.compile(r"[A-Za-z0-9_~%-]+")
_ALPHANUMERIC = re.compile(r"[A-Za-z0-9]+")
_SLUG = re.compile(r"(?:[a-z]+|[0-9]+)(?:-(?:[a-z]+|[0-9]+))*")
_exact_path_hosts: frozenset[str] = frozenset()


def register_exact_path_hosts(hosts: Iterable[str]) -> None:
    """Keep the whole path of every URL on these hosts (``api.example.com``, no scheme or port).

    Replaces the earlier list: call it once at boot, with nothing to clear it.
    """
    global _exact_path_hosts
    _exact_path_hosts = frozenset(host.lower() for host in hosts)


def is_token_like(part: str) -> bool:
    """Whether a piece of a path segment (the text between dots) looks like a secret."""
    if not _TOKEN_CHARACTERS.fullmatch(part) or _SLUG.fullmatch(part):
        return False
    if len(part) >= URL_TOKEN_MIN_LENGTH:
        return True
    return (
        len(part) >= URL_MIXED_TOKEN_MIN_LENGTH
        and _ALPHANUMERIC.fullmatch(part) is not None
        and any(c.isdigit() for c in part)
        and any(c.isalpha() for c in part)
    )


def scrub_path(path: str) -> str:
    """``path`` with each token-like piece of each segment replaced by ``{redacted}``."""
    return "/".join(
        ".".join(URL_REDACTED_SEGMENT if is_token_like(part) else part for part in segment.split("."))
        for segment in path.split("/")
    )


def _scrub_query(query: str) -> str:
    pairs = (pair for pair in query.split("&") if pair)
    return "&".join(f"{pair.partition('=')[0]}={URL_FILTERED_VALUE}" if "=" in pair else URL_FILTERED_VALUE for pair in pairs)


def scrub_url(url: str) -> str:
    """One absolute URL, reduced as described above."""
    try:
        parts = urlsplit(url)
    except ValueError:
        return f"{url.partition('://')[0]}://{URL_FILTERED_VALUE}"
    host = parts.netloc.rpartition("@")[2]
    path = parts.path if (parts.hostname or "") in _exact_path_hosts else scrub_path(parts.path)
    query = f"?{_scrub_query(parts.query)}" if parts.query else ""
    return f"{parts.scheme}://{host}{path}{query}"


def _scrub_match(match: re.Match[str]) -> str:
    text = match.group()
    url = text.rstrip(_TRAILING)
    return scrub_url(url) + text[len(url):]


def scrub_urls_in_text(text: str) -> str:
    """``text`` with every absolute http(s) URL in it reduced by ``scrub_url``."""
    return _URL.sub(_scrub_match, text)
