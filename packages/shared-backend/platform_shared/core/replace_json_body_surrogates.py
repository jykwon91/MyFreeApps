"""Replace the lone surrogates a JSON request body carries, before it is parsed."""
from __future__ import annotations

import json
import re

from platform_shared.core.json_body_constants import ESCAPED_REPLACEMENT, RAW_REPLACEMENT

_UTF8_ENCODINGS = frozenset({"utf-8", "utf-8-sig"})

# Cheap test that runs on every JSON body: only a body that has one of these needs the scan.
_SUSPECT = re.compile(rb"\\u[dD]|\xed[\xa0-\xbf]")

# Left to right, so a pair of backslashes is consumed before anything after it is read:
# ``\ud800`` is an escape only after an even number of backslashes (``\\ud800`` is text).
_TOKEN = re.compile(
    rb"(?P<keep>\\\\|\\u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2})"  # \\ or a high+low escape pair
    rb"|(?P<escaped>\\u[dD][89a-fA-F][0-9a-fA-F]{2})"  # a lone high or low escape
    rb"|(?P<raw>\xed[\xa0-\xbf][\x80-\xbf])"  # a surrogate as CESU-8 bytes
)


def _replacement(match: re.Match[bytes]) -> bytes:
    if match.group("keep") is not None:
        return match.group("keep")
    return ESCAPED_REPLACEMENT if match.group("escaped") is not None else RAW_REPLACEMENT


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
    """
    encoding = json.detect_encoding(body)
    if encoding in _UTF8_ENCODINGS:
        return body if _SUSPECT.search(body) is None else _TOKEN.sub(_replacement, body)
    try:
        as_utf8 = body.decode(encoding, "surrogatepass").encode("utf-8", "surrogatepass")
    except UnicodeError:
        return body
    fixed = _TOKEN.sub(_replacement, as_utf8)
    return body if fixed == as_utf8 else fixed


__all__ = ["replace_json_body_surrogates"]
