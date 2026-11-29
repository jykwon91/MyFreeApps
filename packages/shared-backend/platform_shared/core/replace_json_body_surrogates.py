"""Replace the lone surrogates a JSON request body carries, before it is parsed."""
from __future__ import annotations

import json
import re

from platform_shared.core.json_body_constants import ESCAPED_REPLACEMENT, RAW_REPLACEMENT

_UTF8_ENCODINGS = frozenset({"utf-8", "utf-8-sig"})

# Cheap test that runs on every JSON body: only a body that has one of these needs the scan.
_SUSPECT = re.compile(rb"\\u[dD]|\xed[\xa0-\xbf]")

# A run of backslashes followed by ``u`` and a surrogate: the last backslash starts an escape only
# when the run is odd (``\\ud800`` is text). A high escape takes the low escape after it, if there
# is one, so a real pair is one match. Backslash runs that lead to anything else never match, so
# they cost no Python call. The look-behind makes a match start at the head of its run.
_ESCAPE = re.compile(
    rb"(?<!\\)(?P<run>\\+)u(?:"
    rb"(?P<high>[dD][89abAB][0-9a-fA-F]{2})(?P<low>\\u[dD][c-fC-F][0-9a-fA-F]{2})?"
    rb"|(?P<lone>[dD][c-fC-F][0-9a-fA-F]{2}))"
)
_RAW = re.compile(rb"\xed[\xa0-\xbf][\x80-\xbf]")  # a surrogate as CESU-8 bytes


def _replace_escape(match: re.Match[bytes]) -> bytes:
    run = match.group("run")
    if len(run) % 2 == 0:
        # Literal text, not an escape. A low escape taken after it is still an escape: a lone one.
        text = match.group(0)
        low = match.group("low")
        return text if low is None else text[: -len(low)] + ESCAPED_REPLACEMENT
    if match.group("high") is not None and match.group("low") is not None:
        return match.group(0)  # a real character
    return run[:-1] + ESCAPED_REPLACEMENT


def replace_json_body_surrogates(body: bytes) -> bytes:
    """``body`` with every lone surrogate in it replaced by U+FFFD.

    JSON allows a surrogate as an escape (``\\ud800``) and Python's JSON parser
    also takes it as raw CESU-8 bytes (``ED A0 80``) or as a lone UTF-16 code
    unit; none can be encoded as UTF-8, so a request that carries one ends in a
    500 wherever the text is quoted, validated or stored. A high escape followed
    by a low escape is a real character and stays.

    A UTF-8 body keeps its length (``\\ud800`` and U+FFFD's escape are both six
    bytes, ``ED A0 80`` and U+FFFD both three). A body in another JSON encoding
    (UTF-16, UTF-32) that holds one is returned as UTF-8; one that doesn't is
    returned as it came, as is one that can't be decoded (the parser refuses it).

    A body without a lone surrogate comes back byte for byte, which matters to
    anything that verifies a signature over the raw body (Plaid's webhook hashes
    it): such a verifier sees the rewritten body, so a body that had one fails
    its check (a 401) instead of a 500.
    """
    encoding = json.detect_encoding(body)
    if encoding in _UTF8_ENCODINGS:
        return _clean_utf8(body)
    try:
        as_utf8 = body.decode(encoding, "surrogatepass").encode("utf-8", "surrogatepass")
    except UnicodeError:
        return body
    fixed = _clean_utf8(as_utf8)
    return body if fixed == as_utf8 else fixed


def _clean_utf8(body: bytes) -> bytes:
    if _SUSPECT.search(body) is None:
        return body
    return _RAW.sub(RAW_REPLACEMENT, _ESCAPE.sub(_replace_escape, body))


__all__ = ["replace_json_body_surrogates"]
