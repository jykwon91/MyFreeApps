"""The guild help tab's API: GET /wow/guilds/{slug}/help."""
from __future__ import annotations

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import wow_guilds
from app.core.rate_limit import ClientNetworkLimiter
from app.services.wow.character import character_store_service

from wow_guild_fixtures import GUILD, NOW, make_fetch, professions_json, specializations_json


@pytest.fixture(autouse=True)
def _reset_guild_limiter() -> None:
    wow_guilds.guild_limiter.reset()


async def test_help_returns_members_with_equipped_items_and_recipe_ids(
    client: AsyncClient, db: AsyncSession,
) -> None:
    professions = professions_json(
        (20350, "Enchant Bracer – Minor Health"),  # recipe ability id 20350
        (3273, "Bolt of Linen Cloth"),             # a gear recipe
    )
    await character_store_service.record(make_fetch(professions=professions), now=NOW, viewed=True)
    await character_store_service.record(make_fetch("tiny-john", 2), now=NOW)

    response = await client.get("/wow/guilds/topdeadcenter/help")

    assert response.status_code == 200
    body = response.json()
    slugs = [m["slug"] for m in body["members"]]
    assert "test-character" in slugs
    assert "tiny-john" in slugs

    test = next(m for m in body["members"] if m["slug"] == "test-character")
    assert isinstance(test["equipped"], list)
    assert isinstance(test["recipe_ability_ids"], list)
    assert 20350 in test["recipe_ability_ids"]
    assert 3273 in test["recipe_ability_ids"]
    assert isinstance(test["professions"], list)
    assert any(p["name"] == "Tailoring" for p in test["professions"])


async def test_help_returns_404_for_unknown_guild(client: AsyncClient) -> None:
    response = await client.get("/wow/guilds/no-such-guild/help")
    assert response.status_code == 404


async def test_help_returns_404_before_the_guild_is_stored(client: AsyncClient) -> None:
    response = await client.get("/wow/guilds/topdeadcenter/help")
    assert response.status_code == 404


async def test_help_members_have_level_and_class_name(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)

    body = (await client.get("/wow/guilds/topdeadcenter/help")).json()
    test = next(m for m in body["members"] if m["slug"] == "test-character")

    assert test["level"] == 30
    assert test["class_name"] == "Warlock"
    assert test["name"] == "Test"
    assert test["surname"] == "Character"


async def test_help_equipped_items_have_required_fields(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)

    body = (await client.get("/wow/guilds/topdeadcenter/help")).json()
    test = next(m for m in body["members"] if m["slug"] == "test-character")

    # The fixture's profile has no equipment (equipment=None in make_fetch), so equipped is empty.
    # This test mainly checks the shape.
    assert isinstance(test["equipped"], list)
    for item in test["equipped"]:
        assert "slot" in item
        assert "item_id" in item
        assert "name" in item
        assert "item_level" in item
        assert "inventory_type" in item
        assert "enchantments" in item
        assert isinstance(item["enchantments"], list)


async def test_help_rate_limited(
    client: AsyncClient, db: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    # Override the limiter with a tiny limit so we don't need 60 requests.
    monkeypatch.setattr(wow_guilds, "guild_limiter", ClientNetworkLimiter(max_attempts=1, window_seconds=60))
    assert (await client.get("/wow/guilds/topdeadcenter/help")).status_code == 200
    response = await client.get("/wow/guilds/topdeadcenter/help")
    assert response.status_code == 429


async def test_help_members_include_talents_when_stored(
    client: AsyncClient, db: AsyncSession,
) -> None:
    """talents field is populated from wow_character.talent_points when present."""
    # Warlock Affliction tree (355) with 30 points.
    specs = specializations_json((355, "Affliction", 30), (354, "Demonology", 5))
    await character_store_service.record(make_fetch(specializations=specs), now=NOW, viewed=True)

    body = (await client.get("/wow/guilds/topdeadcenter/help")).json()
    test = next(m for m in body["members"] if m["slug"] == "test-character")

    assert test["talents"] is not None
    assert isinstance(test["talents"], list)
    assert len(test["talents"]) > 0
    affliction_tree = next((t for t in test["talents"] if t["tree_id"] == 355), None)
    assert affliction_tree is not None
    assert affliction_tree["points"] == 30


async def test_help_members_talents_null_when_not_stored(
    client: AsyncClient, db: AsyncSession,
) -> None:
    """talents is None when specializations were never fetched (specializations=None)."""
    # specializations=None means Blizzard's call failed — talent_points stays None.
    await character_store_service.record(make_fetch(specializations=None), now=NOW, viewed=True)

    body = (await client.get("/wow/guilds/topdeadcenter/help")).json()
    test = next(m for m in body["members"] if m["slug"] == "test-character")

    assert test["talents"] is None
