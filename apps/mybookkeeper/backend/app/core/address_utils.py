"""Helpers for free-text postal addresses."""
from __future__ import annotations

import re
from functools import lru_cache

from app.core.us_address_constants import ADDRESS_ABBREVIATIONS, STATE_ABBREVIATIONS

_SEPARATOR = ","
_STATE = "|".join(["[A-Z]{2}", *(f"(?i:{re.escape(name)})" for name in STATE_ABBREVIATIONS)])
_ZIP = r"\d{5}(?:-\d{4})?"
# "... TX 77021" or "... Texas 77021-1234" at the end of a one-line address.
_TRAILING_STATE_ZIP = re.compile(rf"\b({_STATE})\s+({_ZIP})\s*$")
# A whole comma segment that is a state, optionally with a ZIP: "TX 78701", "Texas".
_STATE_ZIP_SEGMENT = re.compile(rf"^(?:{_STATE})(?:\s+{_ZIP})?$")
_COUNTRY_SEGMENT = re.compile(r"^(?:USA|US|U\.S\.A?\.?|United States(?: of America)?)$", re.IGNORECASE)
_STARTS_WITH_HOUSE_NUMBER = re.compile(r"^\d+\s+\S")
_TOKEN_SEPARATOR = r"[\s,]+"


def _segments(address: str) -> list[str]:
    """The address's comma segments, without empty ones or a trailing country."""
    segments = [segment.strip() for segment in address.split(_SEPARATOR) if segment.strip()]
    while segments and _COUNTRY_SEGMENT.match(segments[-1]):
        segments.pop()
    return segments


def location_without_street(address: str | None) -> str | None:
    """Where an address is, without its street: city, state and ZIP, or less.

    ``"12 Elm St, Austin, TX 78701"`` → ``"Austin, TX 78701"``. A unit or other
    leading segment goes with the street, and so does a trailing country, and a
    state may be spelled out: ``"Unit 2, 12 Elm St, Austin, Texas 78701, USA"``
    → ``"Austin, Texas 78701"``. When the last segment is not a state (and ZIP),
    only that last segment is kept. With no comma the street can't be told from
    the city, so only a trailing state and ZIP is kept: ``"12 Elm St Austin TX
    78701"`` → ``"TX 78701"``. Neither found gives None, never the street.
    """
    if not address:
        return None
    if _SEPARATOR not in address:
        match = _TRAILING_STATE_ZIP.search(address)
        return f"{match.group(1)} {match.group(2)}" if match else None
    segments = _segments(address)
    if len(segments) < 2:
        return None
    if len(segments) >= 3 and _STATE_ZIP_SEGMENT.match(segments[-1]):
        return f"{segments[-2]}, {segments[-1]}"
    return segments[-1]


def street_parts(address: str | None) -> list[str]:
    """The street line(s) of an address: the segments before its city and state
    that start with a house number, or the first of them when none does
    (``"Test Plaza, Austin, TX"``). The city and state are never returned."""
    if not address:
        return []
    segments = _segments(address)
    if len(segments) == 1:
        return segments
    drop = 2 if segments and _STATE_ZIP_SEGMENT.match(segments[-1]) else 1
    street = segments[: max(len(segments) - drop, 0)]
    numbered = [segment for segment in street if _STARTS_WITH_HOUSE_NUMBER.match(segment)]
    return numbered or street[:1]


@lru_cache(maxsize=512)
def address_pattern(text: str) -> re.Pattern[str]:
    """A pattern for ``text`` as it may be typed elsewhere: any run of spaces or
    commas between words, an optional trailing ``.`` after a word, ``St`` and
    ``Street`` (and the other street suffixes) interchangeable, any case, and
    never starting or ending inside a longer word or number."""
    groups: dict[str, list[str]] = {}
    for long_form, short_form in ADDRESS_ABBREVIATIONS.items():
        groups.setdefault(short_form, [short_form]).append(long_form)
    words = [word.strip(".,") for word in text.split()]
    parts = []
    for word in filter(None, words):
        variants = groups.get(ADDRESS_ABBREVIATIONS.get(word.lower(), word.lower()))
        if variants:
            alternatives = sorted(variants, key=len, reverse=True)
            parts.append("(?:" + "|".join(re.escape(v) for v in alternatives) + r")\.?")
        else:
            parts.append(re.escape(word) + r"\.?")
    return re.compile(rf"(?<!\w){_TOKEN_SEPARATOR.join(parts)}(?!\w)", re.IGNORECASE)
