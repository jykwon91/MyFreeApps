"""Guild milestones: the first member to clear every dungeon keeps it for good.

Covers the pure rule (what stored numbers prove), ``character_store_service``
claiming milestones in the transaction that stores a member's day (first
claim only, idempotent, a race on the unique key, never from a number
Blizzard didn't send), the guild page's ``milestones`` and migrations 0062 (backfill)
and 0063 (profession milestones removed).
"""
from __future__ import annotations

import importlib.util
import re
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import wow_guilds
from app.core.wow_guild_milestones import (
    GUILD_MILESTONE_KEYS,
    MILESTONE_ALL_DUNGEONS,
)
from app.models.wow.character import WowCharacter
from app.models.wow.guild import WowGuild
from app.models.wow.guild_milestone import WowGuildMilestone
from app.repositories.wow import guild_milestone_repo
from app.services.wow.character import character_store_service
from app.services.wow.character.character_dungeon_table import character_dungeon_table, clearable_dungeon_count
from app.services.wow.character.character_fetch import CharacterFetch
from app.services.wow.character.character_mapper import to_character_response
from app.services.wow.character.character_profile import CharacterProfile
from app.services.wow.guild.guild_milestone_rules import reached_milestones

from wow_guild_fixtures import GUILD, NOW, profile_json

CLEARABLE = clearable_dungeon_count()
ALCHEMY = 171  # a profession id: professions are stored but no longer give a milestone
MIGRATION = Path(__file__).resolve().parents[1] / "alembic" / "versions" / "0062_wow_guild_milestone.py"


pytestmark = pytest.mark.usefixtures("bound_unit_of_work")


@pytest.fixture(autouse=True)
def _reset_guild_limiter() -> None:
    wow_guilds.guild_limiter._buckets.clear()


def _statistics(cleared: int) -> dict[str, Any]:
    """Blizzard's achievement statistics with a final-boss kill for the first ``cleared`` clearable dungeons."""
    clearable = [d for d in character_dungeon_table() if d.statistic_ids]
    return {"categories": [{"id": 14807, "name": "Dungeons & Raids", "sub_categories": [
        {"id": 14821, "name": "Boss Kills", "statistics": [
            {"id": d.statistic_ids[0], "name": d.boss, "quantity": 1.0} for d in clearable[:cleared]
        ]},
    ]}]}


def _professions(*skills: tuple[int, int, int]) -> dict[str, Any]:
    """Blizzard's /professions answer for ``(profession_id, skill, max_skill)`` primaries."""
    return {"primaries": [
        {"profession": {"name": "p", "id": pid}, "tiers": [{"skill_points": skill, "max_skill_points": cap, "known_recipes": []}]}
        for pid, skill, cap in skills
    ], "secondaries": []}


def _fetch(
    slug: str, blizzard_id: int, *, cleared: int | None = None, professions: dict[str, Any] | None = None,
    guild: dict[str, Any] | None = GUILD,
) -> CharacterFetch:
    """``cleared=None``: Blizzard failed on the statistics; ``professions=None``: it failed on the professions."""
    profile = CharacterProfile(
        profile=profile_json(slug, blizzard_id, guild), media=None, equipment=None, statistics=None,
        specializations={}, professions=professions, reputations=None, pvp_summary=None,
        achievement_statistics=None if cleared is None else _statistics(cleared), mounts={}, pets={},
    )
    return CharacterFetch(response=to_character_response(slug, profile), profile=profile, fresh=True)


async def _milestones(db: AsyncSession) -> dict[str, tuple[str, date]]:
    rows = (await db.execute(
        select(WowGuildMilestone.milestone_key, WowCharacter.slug, WowGuildMilestone.first_seen_day)
        .join(WowCharacter, WowCharacter.id == WowGuildMilestone.character_id)
    )).all()
    return {key: (slug, day) for key, slug, day in rows}


# --- the rule -----------------------------------------------------------------


def test_every_dungeon_with_a_boss_statistic_is_the_total_to_clear() -> None:
    assert CLEARABLE == sum(1 for d in character_dungeon_table() if d.statistic_ids) > 0
    # Dungeons with no boss-kill statistic can never show as done, so they aren't asked of anyone.
    assert CLEARABLE < len(character_dungeon_table())


def test_all_dungeons_needs_every_clearable_one() -> None:
    assert reached_milestones(CLEARABLE, CLEARABLE) == [MILESTONE_ALL_DUNGEONS]
    assert reached_milestones(CLEARABLE - 1, CLEARABLE) == []
    # Blizzard never sent it: not "zero", not proof.
    assert reached_milestones(None, CLEARABLE) == []
    # A table with nothing clearable is never "all cleared".
    assert reached_milestones(0, 0) == []


def test_a_maxed_profession_proves_no_milestone() -> None:
    assert reached_milestones(None, CLEARABLE) == []
    assert GUILD_MILESTONE_KEYS == (MILESTONE_ALL_DUNGEONS,)


# --- claiming on store --------------------------------------------------------


async def test_the_first_member_to_clear_every_dungeon_is_recorded_with_the_day_we_saw_it(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW)

    assert await _milestones(db) == {MILESTONE_ALL_DUNGEONS: ("aa-one", NOW.date())}


async def test_a_later_member_cannot_take_a_milestone_and_the_holder_keeps_their_day(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW)
    await character_store_service.record(_fetch("bb-two", 2, cleared=CLEARABLE), now=NOW + timedelta(days=1))
    # The holder is looked up again days later: still their first day.
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW + timedelta(days=5))

    assert await _milestones(db) == {MILESTONE_ALL_DUNGEONS: ("aa-one", NOW.date())}


async def test_two_members_proven_at_the_same_moment_resolve_by_insert_order(db: AsyncSession) -> None:
    for blizzard_id, slug in enumerate(("zz-last", "aa-first"), start=1):
        await character_store_service.record(_fetch(slug, blizzard_id, cleared=CLEARABLE), now=NOW)

    # Not by name or id: whoever's day was stored first.
    assert await _milestones(db) == {MILESTONE_ALL_DUNGEONS: ("zz-last", NOW.date())}


async def test_one_short_of_every_dungeon_records_nothing(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE - 1), now=NOW)

    assert await _milestones(db) == {}


async def test_numbers_blizzard_did_not_send_never_record_anything(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=None, professions=None), now=NOW)

    assert await _milestones(db) == {}


async def test_a_failed_call_later_in_the_day_keeps_the_proof_stored_earlier(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE - 1), now=NOW)
    await character_store_service.record(_fetch("aa-one", 1, cleared=None), now=NOW + timedelta(hours=1))

    # The statistics failed: the day's stored 24 stays 24, so nothing is proven.
    assert await _milestones(db) == {}


async def test_a_maxed_profession_records_nothing(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, professions=_professions((ALCHEMY, 300, 300))), now=NOW)

    assert await _milestones(db) == {}


async def test_a_member_in_no_guild_claims_nothing(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE, guild=None), now=NOW)

    assert await _milestones(db) == {}


async def test_a_claim_that_loses_the_race_does_nothing_and_raises_nothing(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW)
    await character_store_service.record(_fetch("bb-two", 2, cleared=CLEARABLE - 1), now=NOW)
    guild = (await db.execute(select(WowGuild))).scalar_one()
    loser = (await db.execute(select(WowCharacter).where(WowCharacter.slug == "bb-two"))).scalar_one()

    won = await guild_milestone_repo.claim(
        db, guild_id=guild.id, milestone_key=MILESTONE_ALL_DUNGEONS, character_id=loser.id, first_seen_day=NOW.date(),
    )

    assert won is False
    assert await _milestones(db) == {MILESTONE_ALL_DUNGEONS: ("aa-one", NOW.date())}


async def test_the_database_allows_one_holder_per_milestone_and_only_known_keys(db: AsyncSession) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW)
    guild = (await db.execute(select(WowGuild))).scalar_one()
    holder = (await db.execute(select(WowCharacter))).scalar_one()

    async def insert(key: str) -> None:
        async with db.begin_nested():
            db.add(WowGuildMilestone(
                guild_id=guild.id, milestone_key=key, character_id=holder.id, first_seen_day=NOW.date(),
            ))
            await db.flush()

    with pytest.raises(IntegrityError):
        await insert(MILESTONE_ALL_DUNGEONS)
    with pytest.raises(IntegrityError):
        await insert("max-everything")
    with pytest.raises(IntegrityError):
        await insert("max-alchemy")  # a profession milestone, removed in 0063


# --- the guild page -----------------------------------------------------------


async def test_the_guild_page_lists_milestones_earliest_first_even_for_a_holder_who_left(
    client: AsyncClient, db: AsyncSession,
) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=CLEARABLE), now=NOW, viewed=True)
    await character_store_service.record(_fetch("bb-two", 2, cleared=CLEARABLE - 1), now=NOW + timedelta(days=3))
    await db.execute(update(WowCharacter).where(WowCharacter.slug == "aa-one").values(guild_id=None))

    body = (await client.get("/wow/guilds/topdeadcenter")).json()

    assert [m["slug"] for m in body["members"]] == ["bb-two"]
    assert body["milestones"] == [
        {"key": MILESTONE_ALL_DUNGEONS, "slug": "aa-one", "first_seen_day": NOW.date().isoformat()},
    ]


async def test_the_guild_page_has_no_milestones_before_anyone_claims_one(client: AsyncClient) -> None:
    await character_store_service.record(_fetch("aa-one", 1, cleared=3), now=NOW, viewed=True)

    assert (await client.get("/wow/guilds/topdeadcenter")).json()["milestones"] == []


# --- migrations 0062 / 0063 ---------------------------------------------------


def _load(path: Path, name: str) -> Any:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_0063_widens_the_check_back_to_exactly_the_keys_0062_allowed() -> None:
    """0063 deletes profession rows and narrows the CHECK; its downgrade must restore 0062's key list."""
    old = _load(MIGRATION, "migration_0062")
    new = _load(MIGRATION.with_name("0063_wow_guild_milestone_dungeons_only.py"), "migration_0063")

    assert tuple(new._PREVIOUS_KEYS) == tuple(old._KEYS)
    assert new._ALL_DUNGEONS == MILESTONE_ALL_DUNGEONS
    assert new.down_revision == old.revision


class TestFrontendConformance:
    """The page's milestone list is the backend's: a key on one side only is a title nobody can hold or a claim nobody sees."""

    def test_frontend_definitions_match_backend_keys(self) -> None:
        source = (Path(__file__).resolve().parents[2] / "api-client/src/wow/data/guild/guildMilestones.ts").read_text(encoding="utf-8")
        assert sorted(re.findall(r'key: "([a-z-]+)"', source)) == sorted(GUILD_MILESTONE_KEYS)
