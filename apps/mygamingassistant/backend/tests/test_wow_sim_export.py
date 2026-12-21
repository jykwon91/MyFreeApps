"""The sim export: GET /wow/sim-export/members, level-60 members' stored sheets behind a bearer token."""
from __future__ import annotations

from datetime import datetime
from typing import Any

import pytest
from httpx import AsyncClient, Response
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, settings
from app.models.wow.character import WowCharacter
from app.models.wow.guild import WowGuild
from app.services.wow.character import character_store_service

from wow_guild_fixtures import GUILD, NOW, OTHER_GUILD, make_fetch

PATH = "/wow/sim-export/members"
TOKEN = "t" * 40

ITEM: dict[str, Any] = {
    "slot": "HEAD", "item_id": 1234, "name": "Test Helm", "quality": "epic", "item_level": 66,
    "inventory_type": "HEAD", "inventory_type_name": "Head", "subclass_name": "Cloth", "binding": None,
    "armor": "35 Armor", "weapon": None,
    "stats": [{"text": "+11 Shadow Resistance", "equip_bonus": False}, {"text": "+22 Shadow Damage", "equip_bonus": True}],
    "enchantments": ["Enchanted: +8 Intellect"],
    "permanently_enchanted": True, "spells": [], "set_name": None, "requirements": [],
    "durability": None, "durability_low": False, "description": None,
}
TALENTS: dict[str, Any] = {"groups": [
    {"active": True, "picks": [{"id": 20, "rank": 2}, {"id": 10, "rank": 5}]},
    {"active": False, "picks": [{"id": 30, "rank": 1}]},
]}


@pytest.fixture
def token(monkeypatch: pytest.MonkeyPatch) -> str:
    monkeypatch.setattr(settings, "sim_export_token", TOKEN)
    return TOKEN


async def _get(client: AsyncClient, authorization: str | None = f"Bearer {TOKEN}") -> Response:
    headers = {} if authorization is None else {"Authorization": authorization}
    return await client.get(PATH, headers=headers)


async def _member(
    db: AsyncSession, slug: str, blizzard_id: int, *, guild: dict[str, Any] = GUILD, **sheet: Any,
) -> WowCharacter:
    await character_store_service.record(make_fetch(slug, blizzard_id, guild=guild), now=NOW)
    row = (await db.execute(select(WowCharacter).where(WowCharacter.slug == slug))).scalar_one()
    stored = await db.scalar(select(WowCharacter.sheet).where(WowCharacter.id == row.id))
    row.sheet = {**stored, "level": 60, "items": [ITEM], "talents": TALENTS, **sheet}
    await db.flush()
    return row


async def test_it_is_absent_while_no_token_is_configured(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "sim_export_token", "")

    for authorization in (None, "Bearer ", f"Bearer {TOKEN}"):
        assert (await _get(client, authorization)).status_code == 404


@pytest.mark.parametrize(
    "authorization",
    [None, "", "Bearer ", "Bearer wrong", f"Bearer {TOKEN}x", f"Basic {TOKEN}", TOKEN, "Bearer ümlaut"],
)
async def test_it_refuses_anything_but_the_configured_token(
    client: AsyncClient, token: str, authorization: str | None,
) -> None:
    header = None if authorization is None else authorization.encode("latin-1")

    response = await client.get(PATH, headers={} if header is None else {"Authorization": header})

    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_a_short_token_refuses_to_boot() -> None:
    with pytest.raises(ValidationError, match="SIM_EXPORT_TOKEN"):
        Settings(sim_export_token="short")

    assert Settings(sim_export_token="").sim_export_token == ""


async def test_it_exports_each_level_60_members_sim_inputs(
    client: AsyncClient, db: AsyncSession, token: str,
) -> None:
    row = await _member(db, "test-character", 1)
    row.talent_points = [{"tree_id": 302, "points": 7}]
    await db.flush()
    await _member(db, "tiny-john", 2, level=59)

    response = await _get(client)

    assert response.status_code == 200
    assert response.headers["Cache-Control"] == "no-store"
    body = response.json()
    assert body["guild_slug"] == "topdeadcenter"
    assert body["unavailable"] == []
    [member] = body["members"]
    assert len(member.pop("sheet_hash")) == 64
    assert member == {
        "slug": "test-character", "class_id": 9, "race": "Gnome", "level": 60,
        "spec": [{"tree_id": 302, "points": 7}],
        "talents": [{"id": 10, "rank": 5}, {"id": 20, "rank": 2}],
        "items": [{
            "slot": "HEAD", "item_id": 1234, "name": "Test Helm", "inventory_type": "HEAD",
            "enchantments": ["Enchanted: +8 Intellect"], "permanently_enchanted": True,
            # The stat lines are what this copy rolled: a random suffix's live nowhere else.
            "armor": "35 Armor", "stats": ["+11 Shadow Resistance", "+22 Shadow Damage"],
        }],
    }


async def test_unknown_talents_are_null_not_empty(client: AsyncClient, db: AsyncSession, token: str) -> None:
    await _member(db, "test-character", 1, talents=None)
    await _member(db, "tiny-john", 2, talents={"groups": []})

    members = {m["slug"]: m for m in (await _get(client)).json()["members"]}

    assert members["test-character"]["talents"] is None
    assert members["tiny-john"]["talents"] == []


async def test_the_hash_follows_the_sim_inputs_and_nothing_else(
    client: AsyncClient, db: AsyncSession, token: str,
) -> None:
    row = await _member(db, "test-character", 1)
    stored = await db.scalar(select(WowCharacter.sheet).where(WowCharacter.id == row.id))

    async def hash_with(**changes: Any) -> str:
        row.sheet = {**stored, **changes}
        await db.flush()
        return (await _get(client)).json()["members"][0]["sheet_hash"]

    first = await hash_with()

    assert await hash_with(items=[{**ITEM, "durability": "1 / 60"}]) == first
    assert await hash_with(items=[{**ITEM, "item_id": 99}]) != first
    assert await hash_with(items=[{**ITEM, "enchantments": []}]) != first
    assert await hash_with(items=[{**ITEM, "stats": [{"text": "+9 Shadow Damage", "equip_bonus": True}]}]) != first
    assert await hash_with(items=[{**ITEM, "armor": None}]) != first
    assert await hash_with(talents=None) != first


async def test_a_sheet_it_cannot_read_is_reported_not_skipped(
    client: AsyncClient, db: AsyncSession, token: str,
) -> None:
    old = await _member(db, "test-character", 1)
    old.sheet_version = 0
    await db.flush()

    body = (await _get(client)).json()

    assert body == {
        "guild_slug": "topdeadcenter", "members": [],
        "unavailable": [{"slug": "test-character", "reason": "sheet_unreadable"}],
    }


async def test_only_live_members_of_the_operators_guild_are_exported(
    client: AsyncClient, db: AsyncSession, token: str,
) -> None:
    await _member(db, "test-character", 1)
    gone = await _member(db, "tiny-john", 2)
    gone.gone_at = datetime.now(NOW.tzinfo)
    await db.flush()
    await _member(db, "away-guy", 3, guild=OTHER_GUILD)

    assert [m["slug"] for m in (await _get(client)).json()["members"]] == ["test-character"]

    guild = (await db.execute(select(WowGuild).where(WowGuild.blizzard_guild_id == GUILD["id"]))).scalar_one()
    guild.gone_at = NOW
    await db.flush()

    assert (await _get(client)).json() == {"guild_slug": "topdeadcenter", "members": [], "unavailable": []}


async def test_no_stored_guild_is_a_404(client: AsyncClient, token: str) -> None:
    response = await _get(client)

    assert response.status_code == 404
    assert response.json()["detail"] == "guild_not_found"
