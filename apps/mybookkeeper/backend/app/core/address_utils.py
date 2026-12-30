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


_ONLY_A_NUMBER = re.compile(r"^\d+$")
_UNIT_AND_AFTER = re.compile(
    r"\s+(?:apt|apartment|unit|ste|suite|bldg|building|fl|floor)\b.*$|\s*#.*$", re.IGNORECASE,
)
_HAS_A_LETTER = re.compile(r"[^\W\d_]")


def _segments(address: str) -> list[str]:
    """The address's comma segments: no empty ones, no trailing country, and a
    segment that is only a house number joined to the one after it."""
    segments = [segment.strip() for segment in address.split(_SEPARATOR) if segment.strip()]
    while segments and _COUNTRY_SEGMENT.match(segments[-1]):
        segments.pop()
    joined: list[str] = []
    index = 0
    while index < len(segments):
        if _ONLY_A_NUMBER.match(segments[index]) and index + 1 < len(segments):
            joined.append(f"{segments[index]} {segments[index + 1]}")
            index += 2
        else:
            joined.append(segments[index])
            index += 1
    return joined


def _is_numbered(segment: str) -> bool:
    return _STARTS_WITH_HOUSE_NUMBER.match(segment) is not None


def location_without_street(address: str | None) -> str | None:
    """Where an address is, without its street: city, state and ZIP, or less.

    ``"12 Elm St, Austin, TX 78701"`` → ``"Austin, TX 78701"``. A unit or other
    leading segment goes with the street, and so does a trailing country, and a
    state may be spelled out: ``"Unit 2, 12 Elm St, Austin, Texas 78701, USA"``
    → ``"Austin, Texas 78701"``. A segment that starts with a house number is a
    street, never the location: ``"12 Elm St, TX 78701"`` → ``"TX 78701"``,
    ``"Unit 2, 12 Elm St"`` → None. With no comma the street can't be told from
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
    last = segments[-1]
    if _STATE_ZIP_SEGMENT.match(last):
        before = segments[-2]
        return last if _is_numbered(before) else f"{before}, {last}"
    return None if _is_numbered(last) else last


def street_parts(address: str | None) -> list[str]:
    """The street line(s) of an address, each also without its unit: every
    segment but the last that starts with a house number, or when none does the
    first segment before the city (``"Test Plaza, Austin, TX"``). The city and
    state are never returned."""
    if not address:
        return []
    segments = _segments(address)
    if not segments:
        return []
    if len(segments) == 1:
        parts = segments
    else:
        state_last = _STATE_ZIP_SEGMENT.match(segments[-1]) is not None
        body = segments[:-1]
        candidates = body if state_last else segments
        parts = [segment for segment in candidates if _is_numbered(segment)]
        if not parts:
            parts = [] if state_last and len(segments) == 2 else body[:1]
    with_bare_streets = []
    for part in filter(_HAS_A_LETTER.search, parts):
        with_bare_streets.append(part)
        bare = _UNIT_AND_AFTER.sub("", part).strip()
        if bare and bare != part:
            with_bare_streets.append(bare)
    return with_bare_streets


def normalized_address(text: str) -> str:
    """``text`` lowercased, without punctuation, with street suffixes spelled one way."""
    words = [word.strip(".,").lower() for word in text.split()]
    return " ".join(ADDRESS_ABBREVIATIONS.get(word, word) for word in words if word)


@lru_cache(maxsize=512)
def address_regex(text: str) -> str | None:
    """A regex source for ``text`` as it may be typed elsewhere: any run of
    spaces or commas between words, an optional trailing ``.`` after a word,
    ``St`` and ``Street`` (and the other street suffixes) interchangeable, and
    never starting or ending inside a longer word or number (use IGNORECASE).
    None when ``text`` has no letter: nothing to look for, and a pattern built
    from punctuation or a bare number would match inside other identifiers."""
    if not _HAS_A_LETTER.search(text):
        return None
    groups: dict[str, list[str]] = {}
    for long_form, short_form in ADDRESS_ABBREVIATIONS.items():
        groups.setdefault(short_form, [short_form]).append(long_form)
    parts = []
    for word in filter(None, (word.strip(".,") for word in text.split())):
        variants = groups.get(ADDRESS_ABBREVIATIONS.get(word.lower(), word.lower()))
        if variants:
            alternatives = sorted(variants, key=len, reverse=True)
            parts.append("(?:" + "|".join(re.escape(v) for v in alternatives) + r")\.?")
        else:
            parts.append(re.escape(word) + r"\.?")
    return rf"(?<!\w){_TOKEN_SEPARATOR.join(parts)}(?!\w)"
