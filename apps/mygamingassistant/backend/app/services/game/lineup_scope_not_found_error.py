"""Raised when a game or map slug in a lineup request names nothing."""
from __future__ import annotations


class LineupScopeNotFoundError(Exception):
    """The message is the operator-facing ``detail`` ("Game not found" / "Map not found")."""
