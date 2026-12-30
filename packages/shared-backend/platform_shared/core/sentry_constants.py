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

# Only a request or websocket starts a new trace, and one in ten is kept.
TRACE_ROOT_OPS: Final = frozenset({OP.HTTP_SERVER, OP.WEBSOCKET_SERVER})
TRACE_ROOT_SAMPLE_RATE: Final = 0.1

# A path parameter whose name holds one of these terms carries a secret: a calendar
# feed's token, an invite link's token, a signing key. The URL, a span's url.path and
# any text holding its value are rewritten to the route template (see
# sentry_path_scrubbing). Matched on the lowercased name, anywhere in it.
SECRET_PATH_PARAM_TERMS: Final = (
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
)
# A value shorter than this is no capability token (a language code, a short id), and
# replacing it in free text would mangle unrelated words.
SECRET_PATH_VALUE_MIN_LENGTH: Final = 8
