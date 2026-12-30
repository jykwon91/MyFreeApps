"""The key two spellings of one company share, for matching LinkedIn connections.

Matching is exact on this key: there is no fuzzy or partial match.

Discovery's ``posting_fingerprint`` is built on this key and stored in
``discovered_jobs``: any change here changes those hashes, so it needs a
fingerprint version bump and a rehash migration (``test_posting_fingerprint_golden``
fails until then).
"""
from __future__ import annotations

import re
import unicodedata

_LEGAL_SUFFIXES = frozenset({"inc", "llc", "ltd", "corp", "co", "gmbh"})
# Dropped outright, so "L.L.C." reads as "llc" and "Macy's" as "macys".
_JOINING_PUNCTUATION = re.compile(r"[.'’]")


def company_key(name: str) -> str:
    """Lowercased, without punctuation, a leading "The" or trailing legal suffixes.

    A name is never stripped to nothing: "The Co" keeps "co". Returns ``""``
    only for a name with no letters or digits, which matches no company.
    """
    text = _JOINING_PUNCTUATION.sub("", unicodedata.normalize("NFKC", name).lower())
    words = "".join(
        char if unicodedata.category(char)[0] in "LMN" else " " for char in text
    ).split()
    if len(words) > 1 and words[0] == "the":
        words = words[1:]
    while len(words) > 1 and words[-1] in _LEGAL_SUFFIXES:
        words = words[:-1]
    return " ".join(words)
