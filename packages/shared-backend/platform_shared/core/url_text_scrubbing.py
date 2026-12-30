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
- a path segment with a mailbox in it (something before an ``@``, once percent-decoded as
  many times as it was encoded: ``%40``, ``%2540``) is replaced whole by
  ``{redacted}``: it is a mailbox, or a mailbox's id. So is a segment still decoding after
  ``PERCENT_DECODE_MAX_ROUNDS`` rounds, or longer than ``URL_SEGMENT_MAX_LENGTH``, unread: each
  round is a pass over all of it, and the hooks run on the request's event loop;
- inside any other segment, each run of token characters (letters, digits, ``_ ~ % + -``, and a base64 ``=`` ending),
  whatever surrounds it (a dot, ``;``, ``|``, a bracket), that looks like a
  capability token is replaced by ``{redacted}`` (see ``is_token_like``). The rule reads
  the segment, not the host, so a feed on a host nobody listed is covered;
- every query value is ``[Filtered]``, as the SDK's ``url_query_params`` already does
  for the fields it owns (it can't reach a message that repeats the URL);
- the fragment and the credentials are dropped.

Covered: ``http``, ``https``, ``webcal`` and ``ftp`` URLs (and their ``s`` forms) written
out with their scheme, and scheme-relative ones (``//cdn.example.com/x``, ``///cdn.example.com/x``:
two or more slashes, then a hostname of dotted labels or ``localhost`` with an optional ``user@``
and ``:port``, then a path, query, fragment or the end), wherever they sit in a string. A URL
longer than ``URL_MAX_LENGTH`` keeps only its scheme and, when it is a plain hostname, its host
(``https://h.example/[Filtered]``); every URL in text longer than ``URL_TEXT_MAX_LENGTH``, or past
``URL_SCRUB_BUDGET_PER_CALL`` in one hook call, keeps only its scheme (``https://[Filtered]``), and
past ``URL_SCAN_BUDGET_PER_CALL`` a string holding a ``//`` is ``[Filtered]`` whole; a calendar import accepts
only ``http`` and ``https`` (``url_safety``). Every span's name and attributes get the rule
(``sentry_url_scrubbing``), an app's own spans included. Not covered: a URL with no scheme
(``www.vrbo.com/icalendar/<secret>.ics``), a scheme-relative one with an IPv6 or single-label
host (``//[::1]/x``, ``//intranet/x``), or a host with an underscore, a non-ASCII (IDN) label or
a percent-encoded character (``//my_host.internal/x``, ``//bücher.example/x``), and one whose
password holds a ``/``. Telling
a scheme-less URL from other text means guessing that a dotted word before a ``/`` is a host:
over the repository's own text such a guess changes a quarter of what it matches, all of it
not secret (image names ``ghcr.io/<owner>/<image>``, digests, account names), and every
outgoing request has a scheme. A ``pathlib.Path`` is a file path, not a URL: it is sent as its
``repr``, as a string holding the same path would be.

A token shorter than ``URL_MIXED_TOKEN_MIN_LENGTH``, or one of lowercase letters alone or digits
alone, which the rule reads as a word or an id, isn't recognised: over the repository's own URLs
every such run is a real word or id (``cscareerquestions``, ``wordprocessingml``, ``oauth2``, an 18-digit id),
none a secret. A secret of that kind belongs in a route parameter named ``token``, ``secret``...
(see ``secret_path_registry``) or in a header.

Credentials are dropped. A password holding ``/``, ``?`` or ``#`` cuts the address short: the
port then can't be read (``user:pa#ss@h/p``), or the address has credentials and an ``@`` in its
path (``u:p@ss/w0rd@h/p``). Both are read from after the last ``@``, and the host found that way is
kept only if it is a plain hostname with no token-like label, else it is ``[Filtered]``. An ``@``
in a query or fragment never starts this, so ``https://h:8443/a?mail=x@y.com`` keeps its host. With credentials
present, a host with a token-like label is ``[Filtered]`` too, as it may be a password's tail; a
real one (``d111111abcdef8.cloudfront.net``) is lost with it, which is accepted. Query names get the path-segment
rule, so a token, mailbox or base64 padding used as a name is replaced. Not caught: a password
holding ``@`` or ``#`` with only a username before it (``u:a@b#c@h/p`` reads as ``https://b``;
``admin:2024#Spring@db.internal/p`` reads as ``https://admin:2024``), and a username and digits
before a ``/`` (``u:123/abc@h/p`` and ``admin:2024/x@h/p`` read as host ``admin:2024``: a readable
port, indistinguishable from ``h:8443/feed/jane@gmail.com``, so the username and leading digits
survive). A wrong host read from a cut-short password shows at most an email's domain. A segment is a mailbox when something precedes its ``@``
(``jane@gmail.com``); a handle such as ``/users/@me`` is kept. Text such as ``a+b`` or ``x==``
joined to a word is read as one run, so a ``+``-joined slug over 16 characters
(``/search/new+york+city+hotels``) is replaced too; that over-redaction is accepted.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from urllib.parse import SplitResult, urlsplit

from platform_shared.core.percent_decoding import fully_unquoted
from platform_shared.core.sentry_constants import (
    URL_FILTERED_VALUE,
    URL_MATCH_COST,
    URL_MAX_LENGTH,
    URL_MIXED_TOKEN_MIN_LENGTH,
    URL_REDACTED_SEGMENT,
    URL_SCAN_BUDGET_PER_CALL,
    URL_SCRUB_BUDGET_PER_CALL,
    URL_SEGMENT_MAX_LENGTH,
    URL_TEXT_MAX_LENGTH,
    URL_TOKEN_MIN_LENGTH,
)

# A URL with its scheme, or a scheme-relative one (``//cdn.example.com/x``): two or more slashes
# that no word or ``:`` precedes, then a hostname-shaped authority (dotted labels or
# ``localhost``, with an optional ``user@`` before and ``:port`` after) that a path, query,
# fragment, space, quote or closing punctuation ends. So a regex (``//[a-z0-9.-]+``), an XPath
# (``//div[contains(., 'x')]``) or base64 (``AAAB//+``) is not one.
_URL = re.compile(
    r"((?:https?|webcals?|ftps?):(?=//)"
    r"|(?<![\w:/])(?=/{2,}(?:[^\s/?#@'\"<>`]*@)?(?:[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+|localhost)(?::[0-9]+)?(?:[/?#\s'\"<>`),;.\]]|$)))"
    r"/{2,}[^\s'\"<>`]+",
    re.IGNORECASE,
)
# Group 1 is the scheme, empty for a scheme-relative URL.
# The scheme and slashes a scheme-relative URL is read with; they are taken off again.
_RELATIVE_PREFIX = "http://"
# What ``withhold_urls_in_text`` looks for: ``_URL`` without its hostname check, so it finds every
# URL ``_URL`` does (and a regex or an XPath too), at half the cost. Group 1 is the scheme.
_ANY_URL = re.compile(r"((?:https?|webcals?|ftps?):(?=//)|(?<![\w:/]))/{2,}[^\s'\"<>`]+", re.IGNORECASE)
# What each URL ``withhold_urls_in_text`` finds becomes.
_WITHHELD_URL = rf"\1//{URL_FILTERED_VALUE}"
# A matched URL's scheme and slashes, then the address up to its path, query or fragment.
_PREFIX_AND_AUTHORITY = re.compile(r"([^/]*/+)([^/?#]*)")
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
    """A segment too long to judge cheaply, or still decoding after the rounds allowed, is replaced unread."""
    if len(segment) > URL_SEGMENT_MAX_LENGTH:
        return URL_REDACTED_SEGMENT
    decoded = fully_unquoted(segment)
    if decoded is None or _MAILBOX.search(decoded):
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


def _scrub_relative(url: str) -> str:
    relative = url.lstrip("/")
    slashes = url[: len(url) - len(relative)]
    return slashes + scrub_url(f"{_RELATIVE_PREFIX}{relative}").removeprefix(_RELATIVE_PREFIX)


def _withheld(url: str) -> str:
    """``url``, too long to judge, as its scheme and slashes, and its host when that is a plain
    hostname no longer than ``URL_SEGMENT_MAX_LENGTH``: ``https://h.example/[Filtered]``. Credentials,
    or anything that isn't plainly a host, take the host with them."""
    parts = _PREFIX_AND_AUTHORITY.match(url)
    if parts is None:
        return URL_FILTERED_VALUE
    prefix, authority = parts.groups()
    if authority and len(authority) <= URL_SEGMENT_MAX_LENGTH and _is_plain_host(authority):
        return f"{prefix}{authority}/{URL_FILTERED_VALUE}"
    return f"{prefix}{URL_FILTERED_VALUE}"


def _scrubbed(url: str) -> str:
    if len(url) > URL_MAX_LENGTH:  # judging it all would cost a pass per segment
        return _withheld(url)
    if url.startswith("/"):
        return _scrub_relative(url)
    return scrub_url(url)


def withhold_urls_in_text(text: str) -> str:
    """``text`` with every URL in it replaced by its scheme and ``//[Filtered]``, the text around
    them kept, in one pass the regex engine makes on its own (no Python call per URL).

    Anything a ``//`` starts is withheld, a regex or an XPath included: this is for text whose
    URLs are too many to judge, where losing such text is cheaper than judging it."""
    return _ANY_URL.sub(_WITHHELD_URL, text)


def url_scrubber_for_one_call() -> Callable[[str], str]:
    """A ``scrub_urls_in_text`` for every string of one hook call (an event, a span, a breadcrumb,
    a log), sharing one budget of per-URL work between them.

    Reducing a URL costs a pass per segment, and the hooks run on the request's event loop, so
    a caller's span with many headers each packed with URLs must not cost that per header. Each
    URL reduced spends its length plus ``URL_MATCH_COST`` of ``URL_SCRUB_BUDGET_PER_CALL``; text
    without a URL spends nothing. A URL the budget can't pay for, every URL in later strings, and
    every URL in a string longer than ``URL_TEXT_MAX_LENGTH`` are withheld
    (``withhold_urls_in_text``) instead. Even finding URLs costs a regex pass, so a string with no
    ``//`` is returned unread, and once ``URL_SCAN_BUDGET_PER_CALL`` characters of strings holding
    one have been read, each further such string is ``[Filtered]`` whole. Within budget, which an
    ordinary event's few URLs are, the result is exactly ``scrub_urls_in_text``'s.
    """
    remaining = URL_SCRUB_BUDGET_PER_CALL
    unscanned = URL_SCAN_BUDGET_PER_CALL

    def scrub_match(match: re.Match[str]) -> str:
        nonlocal remaining
        text = match.group()
        url = text.rstrip(_TRAILING)
        # A URL too long to judge is withheld reading its host alone (``_withheld``).
        cost = (len(url) if len(url) <= URL_MAX_LENGTH else URL_SEGMENT_MAX_LENGTH) + URL_MATCH_COST
        if cost > remaining:
            remaining = 0
            return match.expand(_WITHHELD_URL)
        remaining -= cost
        return _scrubbed(url) + text[len(url):]

    def scrub(text: str) -> str:
        nonlocal unscanned
        if "//" not in text:  # every URL has one; finding none costs far less than the regex
            return text
        unscanned -= len(text)
        if unscanned < 0:
            return URL_FILTERED_VALUE
        if remaining <= 0 or len(text) > URL_TEXT_MAX_LENGTH:
            return withhold_urls_in_text(text)
        return _URL.sub(scrub_match, text)

    return scrub


def scrub_urls_in_text(text: str) -> str:
    """The single-string form of ``url_scrubber_for_one_call``: ``text`` with every absolute or
    scheme-relative URL in it reduced by ``scrub_url``, within a fresh budget of its own.

    The hooks scrub many strings per call and so share one scrubber; this is for one string, and is
    the reference the budgeted pass and ``withhold_urls_in_text`` are tested against."""
    return url_scrubber_for_one_call()(text)
