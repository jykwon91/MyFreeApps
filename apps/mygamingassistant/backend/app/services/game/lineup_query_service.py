"""Slug-driven lineup queries for the public list, zone-density and review-queue routes.

The routes hand over raw query-string slugs; this module resolves them to ids
through ``game_repo`` and delegates to ``lineup_service``. Unknown slugs follow
the contract the frontend already relies on:

- list: an unknown game / map / target-zone slug is an empty list, and a
  utility-type or agent slug list that resolves to nothing means "no filter".
- zone-density: an unknown game or map slug raises
  :class:`LineupScopeNotFoundError` (404).
- pending: an unknown game slug means "no game filter".

Slugs never resolve across games: map, utility-type and agent lookups are all
scoped to the resolved game's id.
"""
from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.game import game_repo
from app.repositories.game.lineup_repo import LineupFilters
from app.schemas.game.lineup_read import LineupRead
from app.schemas.game.pending_lineups_response import PendingLineupsResponse
from app.services.game import lineup_service
from app.services.game.lineup_scope_not_found_error import LineupScopeNotFoundError
from app.services.game.query_params import parse_side_filter, parse_slug_csv


async def list_accepted(
    db: AsyncSession,
    *,
    game_slug: Optional[str],
    map_slug: Optional[str],
    target_zone_slug: Optional[str],
    side: Optional[str],
    utility_type_slugs: Optional[str],
    agent_slugs: Optional[str],
) -> list[LineupRead]:
    """Accepted lineups narrowed by slug filters.

    A map slug is only read together with a game slug, and a target-zone slug
    only together with a map slug. Raises :class:`InvalidSideFilterError` for an invalid
    ``side`` (checked after the slugs, so an unknown game still wins with ``[]``).
    """
    game_id: Optional[uuid.UUID] = None
    map_id: Optional[uuid.UUID] = None
    target_zone_id: Optional[uuid.UUID] = None

    if game_slug:
        game = await game_repo.get_game_by_slug(db, game_slug)
        if game is None:
            return []
        game_id = game.id

        if map_slug:
            map_obj = await game_repo.get_map_by_slug(db, game_id, map_slug)
            if map_obj is None:
                return []
            map_id = map_obj.id

            if target_zone_slug:
                zone = await game_repo.get_zone_by_slug(db, map_id, target_zone_slug)
                if zone is None:
                    return []
                target_zone_id = zone.id

    utility_type_ids: list[uuid.UUID] = []
    agent_ids: list[uuid.UUID] = []
    if game_id is not None:
        utility_type_ids = await game_repo.list_utility_type_ids_by_slugs(
            db, game_id, parse_slug_csv(utility_type_slugs)
        )
        agent_ids = await game_repo.list_agent_ids_by_slugs(
            db, game_id, parse_slug_csv(agent_slugs)
        )

    filters = LineupFilters(
        game_id=game_id,
        map_id=map_id,
        target_zone_id=target_zone_id,
        side=parse_side_filter(side),
        utility_type_ids=utility_type_ids,
        agent_ids=agent_ids,
        # Public route forces accepted — pending/hidden are operator-only.
        status="accepted",
    )
    return await lineup_service.list_by_filters(db, filters)


async def zone_density(
    db: AsyncSession,
    *,
    game_slug: str,
    map_slug: str,
    side: Optional[str],
    utility_type_slugs: Optional[str],
) -> dict[str, dict]:
    """Per-zone accepted-lineup counts for one map.

    Raises :class:`LineupScopeNotFoundError` for an unknown game or map and
    :class:`InvalidSideFilterError` for an invalid ``side``.
    """
    game = await game_repo.get_game_by_slug(db, game_slug)
    if game is None:
        raise LineupScopeNotFoundError("Game not found")
    map_obj = await game_repo.get_map_by_slug(db, game.id, map_slug)
    if map_obj is None:
        raise LineupScopeNotFoundError("Map not found")

    side_filter = parse_side_filter(side)
    utility_type_ids = await game_repo.list_utility_type_ids_by_slugs(
        db, map_obj.game_id, parse_slug_csv(utility_type_slugs)
    )
    return await lineup_service.get_zone_density(db, map_obj.id, side_filter, utility_type_ids)


async def list_pending(
    db: AsyncSession,
    *,
    limit: int,
    offset: int,
    source_id: Optional[uuid.UUID],
    confidence_max: Optional[float],
    game_slug: Optional[str],
) -> PendingLineupsResponse:
    """The review queue, optionally narrowed to one game (an unknown slug is no filter)."""
    game_id: Optional[uuid.UUID] = None
    if game_slug:
        game = await game_repo.get_game_by_slug(db, game_slug)
        if game is not None:
            game_id = game.id
    return await lineup_service.get_pending(
        db,
        limit=limit,
        offset=offset,
        source_id=source_id,
        confidence_max=confidence_max,
        game_id=game_id,
    )
