"""Raised when a game or map slug in a lineup request names nothing."""
from __future__ import annotations


class LineupScopeNotFoundError(Exception):
    """The message is the 404 ``detail`` the route returns ("Game not found" / "Map not found")."""
