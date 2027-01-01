"""Parse a comma-separated slug query value."""
from __future__ import annotations

from typing import Optional

from app.services.game.invalid_side_filter_error import InvalidSideFilterError

VALID_SIDE_FILTERS = ("side_a", "side_b", "any")


def parse_slug_csv(raw: Optional[str]) -> list[str]:
    """Split ``"a, b,,c"`` into ``["a", "b", "c"]``; ``None`` / blank gives ``[]``."""
    if not raw:
        return []
    return [s.strip() for s in raw.split(",") if s.strip()]


def parse_side_filter(side: Optional[str]) -> Optional[str]:
    """Validate a ``side`` query value; ``None``, ``""`` and ``"any"`` mean no side filter.

    Raises :class:`InvalidSideFilterError` (the route maps it to 422) for anything else.
    """
    if not side or side == "any":
        return None
    if side not in VALID_SIDE_FILTERS:
        raise InvalidSideFilterError("side must be side_a, side_b, or any")
    return side
