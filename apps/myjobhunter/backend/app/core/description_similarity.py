"""Whether two job descriptions are copies of one posting's text."""
from __future__ import annotations

import re
import unicodedata

from app.core.posting_twin_constants import DESCRIPTION_MATCH_THRESHOLD, DESCRIPTION_MIN_WORD_PAIRS

_WORD = re.compile(r"[^\W_]+")


def descriptions_match(first: str | None, second: str | None) -> bool | None:
    """True when one description's word pairs are nearly all in the other's.

    Containment over the shorter text, so a copy cut short by a publisher, or
    one with its own header or footer, still matches. ``None`` when either is
    missing or too short to tell.

    Word pairs rather than words, so two different postings in one field don't
    match on shared vocabulary. Plain Python, not a fuzzy-matching library: the
    backfill migration carries a frozen copy, and a library release must never
    change what was decided.
    """
    first_pairs, second_pairs = _word_pairs(first), _word_pairs(second)
    if min(len(first_pairs), len(second_pairs)) < DESCRIPTION_MIN_WORD_PAIRS:
        return None
    shorter, longer = sorted((first_pairs, second_pairs), key=len)
    return len(shorter & longer) / len(shorter) >= DESCRIPTION_MATCH_THRESHOLD


def _word_pairs(text: str | None) -> set[tuple[str, str]]:
    if not text:
        return set()
    words = _WORD.findall(unicodedata.normalize("NFKC", text).lower())
    return set(zip(words, words[1:]))
