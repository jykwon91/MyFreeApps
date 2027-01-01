"""Sentry options: what its integrations may collect, and which traces it keeps.

sentry-sdk 3's ``data_collection`` defaults collect user identity, request
bodies, cookies, more headers, SQL parameters, queue payloads and AI prompts
and responses. ``SENTRY_DATA_COLLECTION`` keeps to what
``send_default_pii=False`` sent in 2.x. Frame locals stay off too: they hold
addresses, subjects, email bodies and tokens.
"""

from __future__ import annotations

from typing import Final

from sentry_sdk.consts import OP
from sentry_sdk.types import DataCollectionUserOptions

# Header names Sentry filters on top of its own sensitive-key list (auth, token,
# secret, password, key, session, ...): the ones that carry a client's address
# or identity. Query values are all filtered by the url_query_params allowlist.
_IDENTITY_KEY_TERMS: Final = ["forwarded", "-ip", "remote-", "via", "-user"]
# Referer holds the full URL of the page that sent the request, and the
# reset-password and verify-email pages carry ?token=...&email=... in theirs.
_HEADER_KEY_TERMS: Final = [*_IDENTITY_KEY_TERMS, "referer"]

SENTRY_DATA_COLLECTION: Final[DataCollectionUserOptions] = {
    "user_info": False,
    "http_bodies": [],
    "graphql": {"document": False, "variables": False},
    "gen_ai": {"inputs": False, "outputs": False},
    "mcp": {"inputs": False, "outputs": False},
    "database_query_data": False,
    "queues": False,
    "http_headers": {"request": {"mode": "denylist", "terms": _HEADER_KEY_TERMS}},
    # 2.x sent no cookies. A denylist would send every cookie it doesn't
    # name, such as Cloudflare's _cfuvid, cf_clearance and __cf_bm.
    "cookies": {"mode": "off"},
    # No term is allowed, so every value is "[Filtered]" and the names stay:
    # an outgoing call's URL (a job search's terms), an inbound request's
    # query_string and the spans carry what a user typed. The SDK's own
    # sensitive-key list filtered only the names that look secret.
    "url_query_params": {"mode": "allowlist", "terms": []},
    "stack_frame_variables": False,
}

# The span of a request or websocket this app serves.
INBOUND_REQUEST_SPAN_OPS: Final = frozenset({OP.HTTP_SERVER, OP.WEBSOCKET_SERVER})
# Only a request or websocket starts a new trace, and one in ten is kept.
TRACE_ROOT_OPS: Final = INBOUND_REQUEST_SPAN_OPS
TRACE_ROOT_SAMPLE_RATE: Final = 0.1

# A path parameter carries a secret when one of the parts of its name (split on
# "_" and "-") is one of these: ``token``, ``invite_token``, ``api_key``,
# ``share_secret``. Whole parts only, so ``barcode``, ``monkey`` and ``footprint``
# are not. The URL, a span's url.path and any text holding its value are rewritten
# to the route template (see sentry_path_scrubbing).
SECRET_PATH_PARAM_TERMS: Final = frozenset(
    {
        "token",
        "secret",
        "key",
        "code",
        "password",
        "passcode",
        "nonce",
        "signature",
        "otp",
        "hash",
        "credential",
    }
)
# ``code`` names a secret in ``invite_code`` and a plain value in ``country_code``;
# a name with one of these parts next to it is the plain kind.
PLAIN_CODE_QUALIFIERS: Final = frozenset(
    {
        "country", "language", "lang", "locale", "currency", "zip", "post", "postal",
        "area", "state", "region", "status", "error", "http", "color", "colour",
    }
)
# A URL path value shorter than this is no capability token (a language code, a
# short id), so a URL holding it is left as it is.
SECRET_PATH_VALUE_MIN_LENGTH: Final = 8
# Free text (a log line, an exception message) gets the value replaced wherever it
# appears; a shorter value would mangle unrelated words.
SECRET_TEXT_VALUE_MIN_LENGTH: Final = 12
# Event fields that hold deployment names, never request data.
UNSCRUBBED_EVENT_FIELDS: Final = frozenset({"environment", "server_name", "release", "dist", "platform", "sdk"})

# What a request URL keeps of its path when it goes to Sentry (see url_text_scrubbing):
# a path segment is replaced when it looks like a capability token, never because of
# where it sits. A piece of a segment (split at dots, so a feed's ``.ics`` and a JWT's
# three parts are judged apart) is a token when it is made of token characters and is
# at least this long and not a readable slug (words of letters or of digits joined by
# hyphens)...
URL_TOKEN_MIN_LENGTH: Final = 16
# ...or when it is at least this long and plain letters and digits with both kinds
# in it (``a8K2m9Qx``): a short token, where a numeric id or a word is not one.
URL_MIXED_TOKEN_MIN_LENGTH: Final = 8
# A path segment or query name longer than this is replaced unread: judging it costs a pass
# over all of it, and no endpoint name is that long.
URL_SEGMENT_MAX_LENGTH: Final = 2048
# A URL longer than this keeps only its scheme (``https://[Filtered]``): servers refuse far
# shorter ones, so only text built to cost work is that long.
URL_MAX_LENGTH: Final = 16384
# Text longer than this has every URL in it withheld in one pass instead of reduced URL by URL,
# which costs a pass per segment: a header packed with URLs just under the caps above would
# otherwise hold the event loop for a third of a second per megabyte.
URL_TEXT_MAX_LENGTH: Final = 65536
# The per-URL work one hook call (an event, a span, a breadcrumb, a log) may do across all its
# strings, in characters of URL: reducing a URL costs up to ~0.3 us a character (a path of
# 8-times-encoded segments), so this is ~5 ms. A span with 16 headers of 64 KB each would
# otherwise cost ~20 ms a header. Each URL also costs ``URL_MATCH_COST`` for the call it takes
# (~1 us, a short URL's own length), so a run of tiny URLs is paid for too. An ordinary event's
# few URLs use a few hundred characters of it, a long one's a few thousand.
URL_SCRUB_BUDGET_PER_CALL: Final = 16384
URL_MATCH_COST: Final = 16
# The characters of text holding a ``//`` one hook call may search for URLs: the search alone
# costs ~25 ms a megabyte, so this is ~6 ms. Past it, each further such string is ``[Filtered]``
# whole. An error event's strings with a URL in them come to a few kilobytes.
URL_SCAN_BUDGET_PER_CALL: Final = 262144
URL_REDACTED_SEGMENT: Final = "{redacted}"
URL_FILTERED_VALUE: Final = "[Filtered]"
# A breadcrumb's non-JSON value is scrubbed as its repr, cut to this many characters.
URL_REPR_MAX_LENGTH: Final = 8192
URL_TRUNCATED_MARKER: Final = "...[truncated]"

# What a span keeps nothing of when its scrub failed: the URL, the name copied from it,
# the request's headers (the Referer holds a page's URL).
FAILED_SPAN_NAME: Final = "[Filtered]"
UNSAFE_SPAN_ATTRIBUTE_PREFIXES: Final = (
    "url.", "http.request.header.", "http.url", "http.target", "http.route", "sentry.segment.name",
)
# What a span whose scrub failed keeps as written: attributes the SDK sets that never hold a
# request's data. Every other text or list attribute, an app's own included, is ``[Filtered]``.
FAILED_SPAN_KEPT_ATTRIBUTES: Final = frozenset(
    {
        "sentry.op", "sentry.origin", "sentry.trace_lifecycle", "sentry.segment.id", "sentry.segment.name.source",
        "sentry.sdk.name", "sentry.sdk.version", "sentry.sdk.integrations", "sentry.environment", "sentry.release",
        "sentry.platform", "thread.id", "thread.name", "process.runtime.name", "process.runtime.version",
        "server.address", "http.request.method", "network.protocol.name",
    }
)
# Names whose value is a URL fragment: it never reaches a server, so only a user's own
# pasted link or a client-side router holds one, and none of it is worth sending.
URL_FRAGMENT_KEYS: Final = frozenset({"http.fragment", "url.fragment"})
# The attribute of an inbound request's span that holds the request's own URL: its path is
# ``sentry_path_scrubbing``'s, as the event's ``request.url`` is, so its ids stay readable.
INBOUND_REQUEST_URL_ATTRIBUTE: Final = "url.full"
# Attributes holding a URL's path alone, which ``url_scrubber_for_one_call`` can't recognise.
URL_PATH_SPAN_ATTRIBUTES: Final = ("url.path", "http.target")
