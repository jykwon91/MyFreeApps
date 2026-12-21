"""Raised when a classifier reference set cannot be scoped to a real lineup game."""
from __future__ import annotations


class ReferenceScopeError(ValueError):
    """The game, map or agent a classifier reference set was requested for is unusable.

    Raised instead of falling back to every game: a typo'd or deleted hint
    would otherwise silently widen the candidate set and let a CS2 screenshot
    come back with Valorant slugs. A ``ValueError`` so the source API surfaces
    it as a 422 when it is raised while validating a hint.
    """
