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
- a path segment with a mailbox in it (something before an ``@``, once percent-decoded) is replaced whole by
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
``token``, ``secret``... (see ``secret_path_registry``) or in a header.

Credentials are dropped. A password holding ``/``, ``?`` or ``#`` cuts the address short: the
port then can't be read (``user:pa#ss@h/p``), or the address has credentials and an ``@`` in its
path (``u:p@ss/w0rd@h/p``). Both are read from after the last ``@``, and the host found that way is
kept only if it is a plain hostname with no token-like label, else it is ``[Filtered]``. An ``@``
in a query or fragment never starts this, so ``https://h:8443/a?mail=x@y.com`` keeps its host. With credentials
present, a host with a token-like label is ``[Filtered]`` too. Query names get the path-segment
rule, so a token, mailbox or base64 padding used as a name is replaced. Not caught: a password
holding ``@`` or ``#`` with only a username before it (``u:a@b#c@h/p`` reads as ``https://b``;
``admin:2024#Spring@db.internal/p`` reads as ``https://admin:2024``), and a username and digits
before a ``/`` (``u:123/abc@h/p`` and ``admin:2024/x@h/p`` read as host ``admin:2024``: a readable
port, indistinguishable from ``h:8443/feed/jane@gmail.com``, so the username and leading digits
survive). A mailbox percent-encoded twice (``%2540``) is not recognised. A wrong host read from a
cut-short password shows at most an email's domain. A segment is a mailbox when something precedes its ``@``
(``jane@gmail.com``); a handle such as ``/users/@me`` is kept. Text such as ``a+b`` or ``x==``
joined to a word is read as one run, so a ``+``-joined slug over 16 characters
(``/search/new+york+city+hotels``) is replaced too; that over-redaction is accepted.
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
_PLAIN_HOST = re.compile(r"(?:[A-Za-z0-9.-]+|\[[0-9A-Fa-f:.]+\])(?::[0-9]+)?")
_HOST_LABELS = re.compile(r"[.:\[\]]")
# ``jane@gmail.com``, ``<guid>@example.com``: a segment with something before its ``@``. A handle
# (``/users/@me``, ``/@jane``) has nothing before it and is kept.
_MAILBOX = re.compile(r".@")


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
    if _MAILBOX.search(unquote(segment)):
        return URL_REDACTED_SEGMENT
    return _TOKEN_RUN.sub(_scrub_run, segment)


def scrub_path(path: str) -> str:
    """``path`` with each mailbox segment and each token-like run replaced by ``{redacted}``."""
    return "/".join(_scrub_segment(segment) for segment in path.split("/"))


def _scrub_query(query: str) -> str:
    pairs = (pair for pair in query.split("&") if pair)
    return "&".join(
        f"{_scrub_segment(pair.partition('=')[0])}={URL_FILTERED_VALUE}" if "=" in pair else URL_FILTERED_VALUE for pair in pairs
    )


def _assembled(scheme: str, host: str, parts: SplitResult) -> str:
    query = f"?{_scrub_query(parts.query)}" if parts.query else ""
    return f"{scheme}://{host}{scrub_path(parts.path)}{query}"


def _has_token_label(host: str) -> bool:
    return any(is_token_like(label) for label in _HOST_LABELS.split(host))


def _is_plain_host(netloc: str) -> bool:
    """A hostname or bracketed IPv6 address, with an optional port, none of whose labels looks like a token."""
    return _PLAIN_HOST.fullmatch(netloc) is not None and not _has_token_label(netloc)


def _scrub_after_credentials(url: str) -> str:
    """``url`` read from after its last ``@``, for an address whose credentials were cut short.

    The text it takes for the host is never trusted: it is kept only when it is a plain hostname
    (what follows an ``@`` in a query or a fragment is not), else it is ``[Filtered]``.
    """
    scheme, _, rest = url.partition("://")
    if "@" not in rest:
        return f"{scheme}://{URL_FILTERED_VALUE}"
    try:
        parts = urlsplit(f"{scheme}://{rest.rpartition('@')[2]}")
        _ = parts.port
    except ValueError:
        return f"{scheme}://{URL_FILTERED_VALUE}"
    return _assembled(parts.scheme, parts.netloc if _is_plain_host(parts.netloc) else URL_FILTERED_VALUE, parts)


def scrub_url(url: str) -> str:
    """One absolute URL, reduced as described above."""
    try:
        parts = urlsplit(url)
        _ = parts.port  # unreadable when a password with a ``/``, ``?`` or ``#`` was cut short
    except ValueError:
        return _scrub_after_credentials(url)
    if "@" in parts.netloc and "@" in parts.path:  # the password held a ``/``: its rest is in the path
        return _scrub_after_credentials(url)
    host = parts.netloc.rpartition("@")[2]
    # With credentials in the address, a "host" that looks like a token may be the tail of a password.
    if "@" in parts.netloc and _has_token_label(host):
        host = URL_FILTERED_VALUE
    return _assembled(parts.scheme, host, parts)


def _scrub_match(match: re.Match[str]) -> str:
    text = match.group()
    url = text.rstrip(_TRAILING)
    return scrub_url(url) + text[len(url):]


def scrub_urls_in_text(text: str) -> str:
    """``text`` with every absolute URL in it reduced by ``scrub_url``."""
    return _URL.sub(_scrub_match, text)
