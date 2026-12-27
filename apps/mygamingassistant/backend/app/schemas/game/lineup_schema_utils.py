from __future__ import annotations

from typing import Optional

from app.schemas.game.zone_read import ZoneRead

LINEUP_SIDES = ("side_a", "side_b", "any")


def has_polygon(zone: Optional[ZoneRead]) -> bool:
    """True when *zone* exists and carries a non-empty polygon.

    An empty ``polygon_points`` ([]) means the zone was seeded from a fixture
    but never calibrated (no operator-drawn polygon, no shipped geometry).
    In that state there is no real centroid — callers must treat the pin
    position as unknown rather than invent the map centre.
    """
    return zone is not None and bool(zone.polygon_points)


def validate_lineup_side(value: str) -> str:
    if value not in LINEUP_SIDES:
        raise ValueError("side must be side_a, side_b, or any")
    return value


def validate_optional_lineup_side(value: Optional[str]) -> Optional[str]:
    return value if value is None else validate_lineup_side(value)
