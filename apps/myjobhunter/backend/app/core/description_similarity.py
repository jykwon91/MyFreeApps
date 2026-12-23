"""Whether two job descriptions are copies of one posting's text."""
from __future__ import annotations

import re
import unicodedata

from app.core.posting_twin_constants import (
    DESCRIPTION_MATCH_THRESHOLD,
    DESCRIPTION_MIN_LENGTH_RATIO,
    DESCRIPTION_MIN_WORD_PAIRS,
)

# A run of letters or digits. Text without spaces between words (Chinese,
# Japanese) is one long "word", so it has too few pairs and never merges.
_WORD = re.compile(r"[^\W_]+")


def descriptions_match(first: str | None, second: str | None) -> bool | None:
    """``pairs_match`` of the two descriptions' word pairs."""
    return pairs_match(word_pairs(first), word_pairs(second))


def pairs_match(first: frozenset[tuple[str, str]], second: frozenset[tuple[str, str]]) -> bool | None:
    """True when nearly all of the shorter text's word pairs are in the longer one's.

    Containment over the shorter text, so a copy cut short by a publisher, or
    one with its own header or footer, still matches. ``None`` (can't tell,
    never a merge) when the shorter has too few pairs, or too few next to the
    longer: a short, mostly-boilerplate snippet is contained in every posting
    of its employer.

    Word pairs rather than words, so two different postings in one field don't
    match on shared vocabulary. Plain Python, not a fuzzy-matching library: the
    backfill migration carries a frozen copy, and a library release must never
    change what was decided.
    """
    contained, shorter, longer = containment(first, second)
    if shorter < max(DESCRIPTION_MIN_WORD_PAIRS, DESCRIPTION_MIN_LENGTH_RATIO * longer):
        return None
    return contained >= DESCRIPTION_MATCH_THRESHOLD


def containment(
    first: frozenset[tuple[str, str]], second: frozenset[tuple[str, str]],
) -> tuple[float, int, int]:
    """The share of the shorter text's word pairs in the longer one's, and both pair counts."""
    shorter, longer = sorted((first, second), key=len)
    share = len(shorter & longer) / len(shorter) if shorter else 0.0
    return share, len(shorter), len(longer)


def word_pairs(text: str | None) -> frozenset[tuple[str, str]]:
    if not text:
        return frozenset()
    words = _WORD.findall(unicodedata.normalize("NFKC", text).lower())
    return frozenset(zip(words, words[1:]))
