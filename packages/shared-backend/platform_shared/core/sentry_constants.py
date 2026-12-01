"""What Sentry's integrations may collect on their own (``sentry_sdk.init(data_collection=...)``).

sentry-sdk 3's defaults collect user identity, request bodies, cookies, more
headers, SQL parameters, queue payloads and AI prompts and responses. This
keeps to what ``send_default_pii=False`` sent in 2.x. Frame locals stay off
too: they hold addresses, subjects, email bodies and tokens.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from sentry_sdk._types import DataCollectionUserOptions

# Header, cookie and query-string names Sentry filters on top of its own
# sensitive-key list (auth, token, secret, password, key, session, ...): the
# ones that carry a client's address or identity.
_IDENTITY_KEY_TERMS: Final = ["forwarded", "-ip", "remote-", "via", "-user"]

SENTRY_DATA_COLLECTION: Final[DataCollectionUserOptions] = {
    "user_info": False,
    "http_bodies": [],
    "graphql": {"document": False, "variables": False},
    "gen_ai": {"inputs": False, "outputs": False},
    "mcp": {"inputs": False, "outputs": False},
    "database_query_data": False,
    "queues": False,
    "http_headers": {"request": {"mode": "denylist", "terms": _IDENTITY_KEY_TERMS}},
    "cookies": {"mode": "denylist", "terms": _IDENTITY_KEY_TERMS},
    "url_query_params": {"mode": "denylist", "terms": _IDENTITY_KEY_TERMS},
    "stack_frame_variables": False,
}
