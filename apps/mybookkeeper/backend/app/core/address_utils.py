"""Helpers for free-text postal addresses."""
from __future__ import annotations

import re

_SEPARATOR = ","
# "... TX 77021" or "... TX 77021-1234" at the end of a one-line address.
_TRAILING_STATE_ZIP = re.compile(r"\b([A-Z]{2})\s+(\d{5})(?:-\d{4})?\s*$")
# A whole comma segment that is a state, optionally with a ZIP: "TX 78701".
_STATE_ZIP_SEGMENT = re.compile(r"^[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$")


def location_without_street(address: str | None) -> str | None:
    """Where an address is, without its street: city, state and ZIP, or less.

    ``"12 Elm St, Austin, TX 78701"`` → ``"Austin, TX 78701"``. A unit or
    other leading segment is dropped with the street: ``"Unit 2, 12 Elm St,
    Austin, TX 78701"`` → ``"Austin, TX 78701"``. When the last segment is not
    a state (and ZIP), only that last segment is kept. With no comma the
    street can't be told from the city, so only a trailing state and ZIP is
    kept: ``"12 Elm St Austin TX 78701"`` → ``"TX 78701"``. Neither found
    gives None, never the street.
    """
    if not address:
        return None
    if _SEPARATOR not in address:
        match = _TRAILING_STATE_ZIP.search(address)
        return f"{match.group(1)} {match.group(2)}" if match else None
    segments = [segment.strip() for segment in address.split(_SEPARATOR)]
    segments = [segment for segment in segments if segment]
    if len(segments) < 2:
        return None
    if len(segments) >= 3 and _STATE_ZIP_SEGMENT.match(segments[-1]):
        return f"{segments[-2]}, {segments[-1]}"
    return segments[-1]
