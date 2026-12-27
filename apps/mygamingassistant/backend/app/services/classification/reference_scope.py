"""Pick the reference set a classifier call is allowed to offer Claude.

The game of a chapter is knowable from the source's operator scope, in order of
precedence: ``map_hint`` (a map implies its game), ``game_hint``, then the
``agent_hint``'s game. Only a source with none of those leaves the game
genuinely unknown at ingest; that is the single case that gets every lineup
game (Claude detects the game from the HUD and ``scope_guards`` rejects a
cross-game map). A hint that names nothing in the DB is a loud
:class:`ReferenceScopeError`, never a silent widen to all games.
"""
from __future__ import annotations

import logging
import uuid
from typing import Any, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.reference_scope_codes import (
    SCOPE_AGENT_HINT,
    SCOPE_GAME_HINT,
    SCOPE_MAP_HINT,
)
from app.repositories.game import game_repo
from app.repositories.game.reference_repo import (
    get_game_id_for_agent_slug,
    get_game_slug_for_map,
    load_all_games_reference_data,
    load_reference_data,
)
from app.repositories.game.reference_scope_error import ReferenceScopeError
from app.services.classification.classification_result import ClassificationResult
from app.services.classification.classifier_failure_kind import ClassifierFailureKind

logger = logging.getLogger(__name__)


async def load_scoped_reference(
    db: AsyncSession,
    *,
    game_hint: Optional[str] = None,
    map_hint: Optional[str] = None,
    agent_hint: Optional[str] = None,
    fallback_game_id: Optional[uuid.UUID] = None,
) -> tuple[dict[str, Any], Optional[str]]:
    """Return ``(reference_data, pinned_game_slug)``.

    ``pinned_game_slug`` is the game the OPERATOR's hints pin the source to
    (``None`` for an unscoped source, or when only ``fallback_game_id`` scoped
    the set). ``fallback_game_id`` is the already-known game of an existing
    lineup (re-classify): it narrows the reference set when no hint does, but
    it is only a guess, so it is never hard-enforced on Claude's answer.
    """
    game_id: Optional[uuid.UUID] = None
    pinned = True
    if map_hint:
        map_game_slug = await get_game_slug_for_map(db, map_hint)
        if map_game_slug is None:
            raise ReferenceScopeError(
                f"map_hint '{map_hint}' matches no map", scope=SCOPE_MAP_HINT
            )
        if game_hint and game_hint != map_game_slug:
            logger.warning(
                "map_hint '%s' (game '%s') disagrees with game_hint '%s'; the map wins",
                map_hint, map_game_slug, game_hint,
            )
        game_id = await _game_id_for_slug(db, map_game_slug)
    elif game_hint:
        game_id = await _game_id_for_slug(db, game_hint)
    elif agent_hint:
        game_id = await get_game_id_for_agent_slug(db, agent_hint)
        if game_id is None:
            raise ReferenceScopeError(
                f"agent_hint '{agent_hint}' matches no agent", scope=SCOPE_AGENT_HINT
            )
    else:
        game_id = fallback_game_id
        pinned = False

    if game_id is None:
        return await load_all_games_reference_data(db), None
    ref = await load_reference_data(db, game_id)
    return ref, ref["games"][0]["slug"] if pinned else None


async def validate_source_hints(
    db: AsyncSession,
    *,
    game_hint: Optional[str] = None,
    map_hint: Optional[str] = None,
    agent_hint: Optional[str] = None,
) -> None:
    """Raise :class:`ReferenceScopeError` when the source's hints cannot be scoped.

    Runs the classifier's own resolution (:func:`load_scoped_reference`), so a
    source passes here exactly when every chapter of it would get a reference
    set. That resolution only consults ``agent_hint`` when no map or game hint
    is set, so the agent is also checked on its own: a typo'd agent beside a
    valid map would otherwise silently drop the intended agent scope. A source
    with no hints has nothing to validate.
    """
    if not (game_hint or map_hint or agent_hint):
        return
    await load_scoped_reference(
        db, game_hint=game_hint, map_hint=map_hint, agent_hint=agent_hint
    )
    if agent_hint and await get_game_id_for_agent_slug(db, agent_hint) is None:
        raise ReferenceScopeError(
            f"agent_hint '{agent_hint}' matches no agent", scope=SCOPE_AGENT_HINT
        )


async def _game_id_for_slug(db: AsyncSession, game_slug: str) -> uuid.UUID:
    game = await game_repo.get_game_by_slug(db, game_slug)
    if game is None:
        raise ReferenceScopeError(
            f"game_hint '{game_slug}' matches no game", scope=SCOPE_GAME_HINT
        )
    return game.id


def scope_failure_result(exc: ReferenceScopeError, *, context: str) -> ClassificationResult:
    """Failed result for a source whose hints cannot be scoped to a game.

    Returned (not raised) so the ingest orchestrator's ``not result.success``
    branch skips the chapter instead of keeping it unclassified, and a
    re-classify returns a clean failure rather than a 500. Logged once at ERROR.
    ``error_codes`` holds the stable token only; the detail text is the reasoning.
    """
    logger.error(
        "classifier reference scope failed: %s code=%s detail=%s", context, exc.code, exc
    )
    return ClassificationResult(
        success=False,
        error_codes=[exc.code],
        reasoning=f"Classifier scope hint is unusable: {exc}",
        failure_kind=ClassifierFailureKind.CONFIG,
    )
