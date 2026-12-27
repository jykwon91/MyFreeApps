"""Slug-by-id lookups the ingest post-processors use for their classifier hints."""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.game import Game
from app.models.game.utility_type import UtilityType
from app.repositories.game import game_repo


@pytest.mark.asyncio
async def test_game_slug_by_id(db: AsyncSession) -> None:
    game = Game(slug="slug-by-id-game", name="G", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()

    assert await game_repo.get_game_slug_by_id(db, game.id) == "slug-by-id-game"
    assert await game_repo.get_game_slug_by_id(db, uuid.uuid4()) is None


@pytest.mark.asyncio
async def test_utility_type_slug_by_id(db: AsyncSession) -> None:
    game = Game(slug="slug-by-id-ut-game", name="G", side_a_label="T", side_b_label="CT")
    db.add(game)
    await db.flush()
    utility = UtilityType(game_id=game.id, slug="slug-by-id-smoke", name="Smoke")
    db.add(utility)
    await db.flush()

    assert await game_repo.get_utility_type_slug_by_id(db, utility.id) == "slug-by-id-smoke"
    assert await game_repo.get_utility_type_slug_by_id(db, uuid.uuid4()) is None
