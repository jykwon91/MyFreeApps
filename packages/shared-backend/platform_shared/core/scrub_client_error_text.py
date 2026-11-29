"""Take the obvious secrets and addresses out of client-sent error text before it is kept.

An error message or stack can quote whatever the app was handling: a request URL
with a token in its query, an ``Authorization`` header, the email typed into a form.
This removes the shapes that are recognisable. It can't find free-form user text,
which is why reports are kept only for ``CLIENT_ERROR_RETENTION_DAYS``.
"""
from __future__ import annotations

import re

from platform_shared.core.mask_email_addresses import mask_email_addresses

REDACTED = "[redacted]"

# A JWT: base64url header and payload (the header always starts "eyJ"), then a signature.
_JWT = re.compile(r"\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*")
# The phone's refresh token: "<session uuid>.<secret>.<64 hex signature>".
_REFRESH_TOKEN = re.compile(
    r"\b[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\.[A-Za-z0-9_-]{16,}\.[0-9a-fA-F]{64}\b"
)
_BEARER = re.compile(r"(?i)\b(bearer)\s+[A-Za-z0-9._~+/=-]+")
# "token=…", "password: …", '"refresh_token":"…"'. The name and separator are kept, so
# the text still says what was there.
_NAMED_SECRET = re.compile(
    r"(?i)\b("
    r"access_token|refresh_token|id_token|token|password|passwd|secret|api_key|apikey"
    r"|authorization|cookie|set-cookie|session_id|sessionid"
    # "Authorization: Bearer …" keeps its scheme; _BEARER has taken the token already.
    r")(\"?'?\s*[:=]\s*\"?'?)(?!bearer\s)[^\s\"'&,;}]+"
)
# Hashes, signatures and other long hex secrets.
_LONG_HEX = re.compile(r"\b[0-9a-fA-F]{40,}\b")


def scrub_client_error_text(text: str) -> str:
    """``text`` with emails cut to their domain and tokens replaced by ``[redacted]``. Idempotent."""
    scrubbed = _JWT.sub(REDACTED, text)
    scrubbed = _REFRESH_TOKEN.sub(REDACTED, scrubbed)
    scrubbed = _BEARER.sub(lambda match: f"{match.group(1)} {REDACTED}", scrubbed)
    scrubbed = _NAMED_SECRET.sub(lambda match: f"{match.group(1)}{match.group(2)}{REDACTED}", scrubbed)
    scrubbed = _LONG_HEX.sub(REDACTED, scrubbed)
    return mask_email_addresses(scrubbed)


__all__ = ["REDACTED", "scrub_client_error_text"]
