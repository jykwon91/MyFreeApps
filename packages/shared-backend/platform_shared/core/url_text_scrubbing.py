"""Reduce the URLs in a piece of text to what is safe to keep.

An outgoing request's URL reaches Sentry in a breadcrumb (httpx's ``HTTP Request:
GET <url>`` log line, the HTTP client's ``url``), in the name and attributes of the
client span, in the text of ``raise_for_status``'s exception and in any log line that
formats one. Each part can hold what a user typed or a secret: a calendar feed keeps
its secret in the path (``/icalendar/<secret>.ics``) and sometimes the owner's address
(``/ical/jane%40gmail.com/private-<secret>/basic.ics``), a search keeps its terms in
the query, a pasted link keeps anything in the fragment, an address may carry
``user:password@``.

A URL becomes ``scheme://host[:port]/path?name=[Filtered]``:

- the host and the path's literal segments stay, so the report still says which
  service and endpoint failed;
- a path segment holding an ``@`` (once percent-decoded) is replaced whole by
  ``{redacted}``: it is a mailbox, or a mailbox's id;
- inside any other segment, each run of token characters (letters, digits, ``_ ~ % + -``, and a base64 ``=`` ending),
  whatever surrounds it (a dot, ``;``, ``|``, a bracket), that looks like a
  capability token is replaced by ``{redacted}`` (see ``is_token_like``). The rule reads
  the segment, not the host, so a feed on a host nobody listed is covered;
- every query value is ``[Filtered]``, as the SDK's ``url_query_params`` already does
  for the fields it owns (it can't reach a message that repeats the URL);
- the fragment and the credentials are dropped.

Covered: ``http``, ``https``, ``webcal`` and ``ftp`` URLs (and their ``s`` forms) written
out with their scheme, wherever they sit in a string; a calendar import accepts only
``http`` and ``https`` (``url_safety``). Not covered: a scheme-relative ``//host/path``,
a URL with no scheme, and the name or attributes of a span that isn't an ``http.client``
span (a custom span an app starts around a URL keeps what the app put in it).

A token shorter than ``URL_MIXED_TOKEN_MIN_LENGTH``, or a lowercase one the rule reads as
a word, isn't recognised; a secret of that kind belongs in a route parameter named
``token``, ``secret``... (see ``secret_path_registry``) or in a header. Credentials are
cut at the address's last ``@``. An address with a port or credentials that has another ``@``
after it (a password holding ``/``, ``?``, ``#`` or ``@``) is read as everything up to that last
``@`` being credentials, so ``https://h:8443/a?mail=x@y.com`` loses its host and path (it is
never kept in part). Text such as ``a+b`` or ``x==`` joined to a word is read as one run.
"""

from __future__ import annotations

import re
from urllib.parse import SplitResult, unquote, urlsplit

from platform_shared.core.sentry_constants import (
    URL_FILTERED_VALUE,
    URL_MIXED_TOKEN_MIN_LENGTH,
    URL_REDACTED_SEGMENT,
    URL_TOKEN_MIN_LENGTH,
)

_URL = re.compile(r"(?:https?|webcals?|ftps?)://[^\s'\"<>`]+", re.IGNORECASE)
# What ends a sentence or closes a bracket around a URL, not the URL.
_TRAILING = ".,;:!?)"
# ``+`` and a trailing ``=`` or ``==`` belong to a standard-base64 token, so one is judged whole.
_TOKEN_RUN = re.compile(r"[A-Za-z0-9_~%+-]+={0,2}")
_ALPHANUMERIC = re.compile(r"[A-Za-z0-9]+")
_SLUG = re.compile(r"(?:[a-z]+|[0-9]+)(?:-(?:[a-z]+|[0-9]+))*")


def is_token_like(run: str) -> bool:
    """Whether a run of token characters looks like a secret."""
    if not _TOKEN_RUN.fullmatch(run) or _SLUG.fullmatch(run):
        return False
    if len(run) >= URL_TOKEN_MIN_LENGTH:
        return True
    return (
        len(run) >= URL_MIXED_TOKEN_MIN_LENGTH
        and _ALPHANUMERIC.fullmatch(run) is not None
        and any(c.isdigit() for c in run)
        and any(c.isalpha() for c in run)
    )


def _scrub_run(match: re.Match[str]) -> str:
    return URL_REDACTED_SEGMENT if is_token_like(match.group()) else match.group()


def _scrub_segment(segment: str) -> str:
    if "@" in unquote(segment):
        return URL_REDACTED_SEGMENT
    return _TOKEN_RUN.sub(_scrub_run, segment)


def scrub_path(path: str) -> str:
    """``path`` with each mailbox segment and each token-like run replaced by ``{redacted}``."""
    return "/".join(_scrub_segment(segment) for segment in path.split("/"))


def _scrub_query(query: str) -> str:
    pairs = (pair for pair in query.split("&") if pair)
    return "&".join(f"{pair.partition('=')[0]}={URL_FILTERED_VALUE}" if "=" in pair else URL_FILTERED_VALUE for pair in pairs)


def _broken_credentials_removed(url: str) -> str:
    """``url`` from after its last ``@``: the address, when a password held a ``/``, ``?`` or ``#``."""
    scheme, _, rest = url.partition("://")
    return f"{scheme}://{rest.rpartition('@')[2]}"


def _credentials_cut_short(parts: SplitResult) -> bool:
    """Whether the address has credentials (or a port) and an ``@`` after it: the password held a ``/``, ``?``, ``#`` or ``@``."""
    return (":" in parts.netloc or "@" in parts.netloc) and "@" in f"{parts.path}{parts.query}{parts.fragment}"


def scrub_url(url: str) -> str:
    """One absolute URL, reduced as described above."""
    try:
        parts = urlsplit(url)
        _ = parts.port  # unreadable when a password with a ``/``, ``?`` or ``#`` was cut short
        if _credentials_cut_short(parts):
            raise ValueError(url)
    except ValueError:
        if "@" not in url:
            return f"{url.partition('://')[0]}://{URL_FILTERED_VALUE}"
        return scrub_url(_broken_credentials_removed(url))
    host = parts.netloc.rpartition("@")[2]
    query = f"?{_scrub_query(parts.query)}" if parts.query else ""
    return f"{parts.scheme}://{host}{scrub_path(parts.path)}{query}"


def _scrub_match(match: re.Match[str]) -> str:
    text = match.group()
    url = text.rstrip(_TRAILING)
    return scrub_url(url) + text[len(url):]


def scrub_urls_in_text(text: str) -> str:
    """``text`` with every absolute URL in it reduced by ``scrub_url``."""
    return _URL.sub(_scrub_match, text)
