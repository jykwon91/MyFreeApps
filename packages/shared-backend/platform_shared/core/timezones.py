"""IANA time zone names, for validating one a client sends."""
from __future__ import annotations

from functools import lru_cache
from zoneinfo import available_timezones


@lru_cache(maxsize=1)
def _known_timezones() -> frozenset[str]:
    return frozenset(available_timezones())


def is_known_timezone(name: str) -> bool:
    """Whether ``name`` is exactly an IANA zone this server can load.

    A membership test, not ``ZoneInfo(name)``: that raises OSError for a region
    folder ("America") and, on a case-insensitive filesystem, loads "america/chicago".
    """
    return name in _known_timezones()
