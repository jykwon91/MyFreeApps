"""Raised when a classifier reference set cannot be scoped to a real lineup game."""
from __future__ import annotations

from app.core.reference_scope_codes import REFERENCE_SCOPE_ERROR_PREFIX


class ReferenceScopeError(ValueError):
    """The game, map or agent a classifier reference set was requested for is unusable.

    Raised instead of falling back to every game: a typo'd or deleted hint
    would otherwise silently widen the candidate set and let a CS2 screenshot
    come back with Valorant slugs. A ``ValueError`` so the source API surfaces
    it as a 422 when it is raised while validating a hint.

    ``scope`` says which hint (or lookup) failed; ``code`` is the stable
    machine-readable token (``reference_scope_error:map_hint``) that callers
    route on, while ``str(exc)`` carries the human detail.
    """

    def __init__(self, message: str, *, scope: str) -> None:
        super().__init__(message)
        self.scope = scope

    @property
    def code(self) -> str:
        return f"{REFERENCE_SCOPE_ERROR_PREFIX}:{self.scope}"
