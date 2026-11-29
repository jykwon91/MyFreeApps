"""Take the obvious secrets and personal numbers out of client-sent error text before it is kept.

An error message or stack can quote whatever the app was handling: a request URL
with a token in its query, an ``Authorization`` header, a cookie, an API key, the
email typed into a form. This removes the shapes that are recognisable. It can't
find free-form user text, which is why reports are kept only for
``CLIENT_ERROR_RETENTION_DAYS``.

Every pattern runs in linear time: a name or value can only start where the
previous character can't continue it, so no input makes a pattern rescan the
text from every position (``tests/test_scrub_client_error_text.py`` times it).
"""
from __future__ import annotations

import math
import re
from collections import Counter
from collections.abc import Callable

from platform_shared.core.mask_email_addresses import mask_email_addresses

REDACTED = "[redacted]"

# A run of base64url segments joined by dots, where a JWT can sit: a header
# that starts "eyJ", a payload, then a signature (see _redact_jwts).
_DOTTED_RUN = re.compile(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*)*")
_JWT_HEADER_PREFIX = "eyJ"
# The phone's refresh token: "<session uuid>.<secret>.<64 hex signature>".
_REFRESH_TOKEN = re.compile(
    r"(?<![0-9a-fA-F-])[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\.[A-Za-z0-9_-]{16,}\.[0-9a-fA-F]{64}(?![0-9a-fA-F])"
)
# Keys whose prefix says what they are: OpenAI and Anthropic, GitHub, Stripe,
# webhook signing secrets, Plaid, Slack, AWS, Google.
_KNOWN_KEY = re.compile(
    r"(?<![A-Za-z0-9_-])(?:"
    r"sk-[A-Za-z0-9_-]{16,}"
    r"|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}"
    r"|(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}"
    r"|whsec_[A-Za-z0-9+/=]{16,}"
    r"|(?:access|public|link|processor)-(?:production|sandbox|development)-[A-Za-z0-9-]{8,}"
    r"|xox[abprs]-[A-Za-z0-9-]{10,}"
    r"|AKIA[0-9A-Z]{16}"
    r"|AIza[0-9A-Za-z_-]{35}"
    r")"
)

# A header or field name: words joined by "_" or "-" ("x-api-key", "csrf_token").
# The look-behind starts a name only where a name can start, so a long run of
# words is matched once, not once per word.
_NAME_START = r"(?<![A-Za-z0-9_-])"
_NAME_WORDS = r"(?:[A-Za-z0-9]+[_-])*"
# "Authorization", "Cookie", "Set-Cookie": the whole value is secret, every
# cookie pair and whatever follows an auth scheme, up to the end of the line.
_LINE_SECRET = re.compile(
    rf"(?i){_NAME_START}(?P<name>{_NAME_WORDS}(?:authorization|cookie))"
    r"(?P<sep>\"?'?\s*[:=]\s*)"
    r"(?P<value>\"[^\"\r\n]*\"|'[^'\r\n]*'|[^\r\n\"']+)"
)
# "token=…", "client_secret: …", '"refresh_token":"…"', "x-api-key=…". The name
# and separator are kept, so the text still says what was there.
_NAMED_SECRET = re.compile(
    rf"(?i){_NAME_START}(?P<name>"
    rf"{_NAME_WORDS}(?:token|secret|key|code|state|session|pin|otp|password|passwd|signature|credentials?)"
    r"|apikey|sessionid|sid|auth|jwt"
    r")(?![A-Za-z0-9])"
    r"(?P<sep>\"?'?\s*[:=]\s*)"
    r"(?P<value>\"[^\"\r\n]*\"|'[^'\r\n]*'|\[redacted\]|[^\s\"'&,;}\]>]+)"
)
# The scheme in front of an Authorization value, kept so the text says which one it was.
_SCHEME_PREFIX = re.compile(r"(?i)(bearer|basic|digest|token)\s+")
# "Bearer eyJ…", "Basic dXNlcjpwYXNz" outside a header. The credential must look
# like one (8+ characters with a capital, a digit or a symbol), so "the bearer of"
# and "basic authentication" stay as they are.
_AUTH_SCHEME = re.compile(
    r"(?<![A-Za-z0-9])((?i:bearer|basic|digest))\s+"
    r"(?=[A-Za-z0-9._~+/=-]*[A-Z0-9._~+/=-])[A-Za-z0-9._~+/=-]{8,}"
)
# Hashes, signatures and other long hex secrets.
_LONG_HEX = re.compile(r"(?<![0-9a-fA-F])[0-9a-fA-F]{40,}(?![0-9a-fA-F])")
# Long base64url runs: session ids, API keys, signed URLs. Kept when they read
# like an identifier (see _looks_random).
_LONG_BASE64URL = re.compile(r"(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{32,}(?![A-Za-z0-9_-])")
# Random text has at least this many bits of entropy per character; English
# and code identifiers fall well below it.
_RANDOM_ENTROPY_BITS = 3.5
# "jane%40example.com", as it appears in a URL. Matched anchored at the start
# of each run of local-part characters (see _sub_from_starts).
_PERCENT_ENCODED_EMAIL_START = re.compile(r"(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]")
_PERCENT_ENCODED_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+%40([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)", re.IGNORECASE)
# A US Social Security number or employer identification number.
_SSN = re.compile(r"(?<![0-9-])\d{3}-\d{2}-\d{4}(?![0-9-])")
_EIN = re.compile(r"(?<![0-9-])\d{2}-\d{7}(?![0-9-])")


def _redact_jwt_segments(run: str) -> str:
    segments = run.split(".")
    kept: list[str] = []
    index = 0
    while index < len(segments):
        header = segments[index]
        is_jwt = (
            header.startswith(_JWT_HEADER_PREFIX)
            and len(header) > len(_JWT_HEADER_PREFIX)
            and index + 2 < len(segments)
            and segments[index + 1] != ""
        )
        if is_jwt:
            kept.append(REDACTED)
            index += 3
        else:
            kept.append(header)
            index += 1
    return ".".join(kept)


def _redact_jwts(text: str) -> str:
    """``text`` with every JWT replaced, checked segment by segment in one pass."""
    return _DOTTED_RUN.sub(lambda match: _redact_jwt_segments(match.group(0)), text)


def _sub_from_starts(
    text: str, starts: re.Pattern[str], pattern: re.Pattern[str], replace: Callable[[re.Match[str]], str]
) -> str:
    """``pattern.sub`` that tries ``pattern`` only where ``starts`` finds a start.

    ``pattern`` is matched anchored at each start, so a run of characters is
    scanned from its start once rather than from every position inside it.
    """
    pieces: list[str] = []
    kept_from = 0
    for start in starts.finditer(text):
        if start.start() < kept_from:
            continue
        match = pattern.match(text, start.start())
        if match:
            pieces.append(text[kept_from : match.start()])
            pieces.append(replace(match))
            kept_from = match.end()
    pieces.append(text[kept_from:])
    return "".join(pieces)


def _entropy_bits(text: str) -> float:
    counts = Counter(text)
    return -sum(count / len(text) * math.log2(count / len(text)) for count in counts.values())


def _looks_random(run: str) -> bool:
    has_classes = any(c.isdigit() for c in run) and any(c.isupper() for c in run) and any(c.islower() for c in run)
    return has_classes and _entropy_bits(run) >= _RANDOM_ENTROPY_BITS


def _quoted(value: str) -> tuple[str, str]:
    """The quote around ``value`` (or "") and what is inside it."""
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[0], value[1:-1]
    return "", value


def _keep_name(match: re.Match[str]) -> str:
    quote, _ = _quoted(match.group("value"))
    return f"{match.group('name')}{match.group('sep')}{quote}{REDACTED}{quote}"


def _keep_name_and_scheme(match: re.Match[str]) -> str:
    quote, inner = _quoted(match.group("value"))
    scheme = _SCHEME_PREFIX.match(inner)
    kept = f"{scheme.group(1)} " if scheme else ""
    return f"{match.group('name')}{match.group('sep')}{quote}{kept}{REDACTED}{quote}"


def scrub_client_error_text(text: str) -> str:
    """``text`` with emails cut to their domain, secrets and SSN/EIN shapes replaced by ``[redacted]``. Idempotent."""
    scrubbed = _redact_jwts(text)
    scrubbed = _REFRESH_TOKEN.sub(REDACTED, scrubbed)
    scrubbed = _KNOWN_KEY.sub(REDACTED, scrubbed)
    scrubbed = _LINE_SECRET.sub(_keep_name_and_scheme, scrubbed)
    scrubbed = _NAMED_SECRET.sub(_keep_name, scrubbed)
    scrubbed = _AUTH_SCHEME.sub(lambda match: f"{match.group(1)} {REDACTED}", scrubbed)
    scrubbed = _LONG_HEX.sub(REDACTED, scrubbed)
    scrubbed = _LONG_BASE64URL.sub(lambda match: REDACTED if _looks_random(match.group(0)) else match.group(0), scrubbed)
    scrubbed = _SSN.sub(REDACTED, scrubbed)
    scrubbed = _EIN.sub(REDACTED, scrubbed)
    scrubbed = _sub_from_starts(
        scrubbed, _PERCENT_ENCODED_EMAIL_START, _PERCENT_ENCODED_EMAIL, lambda match: f"***%40{match.group(1)}"
    )
    return mask_email_addresses(scrubbed)


__all__ = ["REDACTED", "scrub_client_error_text"]
