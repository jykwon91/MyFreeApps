"""Stored WoW Forever guilds: membership and recipes on each look-up, and the roster refresh.

Pure: the guild / roster mappers drop anything malformed. Against Postgres:
a look-up stores the character's guild and recipes, only a person's look-up
keeps a guild watched, a rank survives only within the same guild, and the
scheduled refresh (``guild_roster_service``) stores every member, sets ranks,
drops members who left, and never empties a guild on a failure or an
unreadable answer.
"""
from __future__ import annotations

import dataclasses
from datetime import datetime, timedelta
from typing import Any

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.wow_guild_unlisted_reason import GuildUnlistedReason
from app.core.wow_guild import (
    GUILD_RANK_MAX,
    GUILD_NOT_FOUND_ERROR,
    GUILD_ROSTER_MISMATCH_ERROR,
    GUILD_REFRESH_COOLDOWN,
    GUILD_ROSTER_JOB_INTERVAL,
    GUILD_ROSTER_REFRESH_EVERY,
    GUILD_ROSTER_STALE_AFTER,
    GUILD_SLUG,
    GUILD_TRACKED_FOR,
)
from app.models.wow.character import WowCharacter
from app.models.wow.character_recipe import WowCharacterRecipe
from app.models.wow.guild import WowGuild
from app.models.wow.recipe import WowRecipe
from app.schemas.wow.guild.guild_response import GuildResponse
from app.repositories.wow import character_repo, guild_repo, recipe_repo
from app.services.wow.blizzard.blizzard_token_cache import BlizzardTokenCache
from app.services.wow.character import character_lookup_service, character_service, character_store_service
from app.services.wow.character.blizzard_character_client import BlizzardCharacterClient
from app.services.wow.character.character_fetch import CharacterFetch
from app.services.wow.guild import guild_roster_service, guild_view_service
from app.services.wow.character.character_talents_mapper import active_tree_points
from app.services.wow.guild.guild_mapper import to_guild_identity, to_roster
from app.services.wow.guild.guild_refresh_outcome import GuildRefreshOutcome
from app.services.wow.guild.guild_roster_entry import GuildRosterEntry
from app.services.wow.guild.guild_roster_mismatch_error import GuildRosterMismatchError
from app.services.wow.guild.guild_unlisted import unlisted_entries

from wow_guild_fixtures import GUILD, NOW, OTHER_GUILD, make_fetch, professions_json, profile_json, specializations_json


async def _character(db: AsyncSession, slug: str) -> WowCharacter:
    return (await db.execute(select(WowCharacter).where(WowCharacter.slug == slug))).scalar_one()


async def _guild(db: AsyncSession) -> WowGuild:
    return (await db.execute(select(WowGuild).where(WowGuild.blizzard_guild_id == GUILD["id"]))).scalar_one()


async def _known(db: AsyncSession, slug: str) -> set[int]:
    character = await _character(db, slug)
    rows = await db.execute(select(WowCharacterRecipe.recipe_id).where(WowCharacterRecipe.character_id == character.id))
    return set(rows.scalars())


# --- pure: active_tree_points -----------------------------------------------


def test_active_tree_points_returns_none_when_specializations_failed() -> None:
    assert active_tree_points(None) is None


def test_active_tree_points_returns_empty_when_active_set_has_no_points() -> None:
    specs = {"specialization_groups": [{"is_active": True, "specializations": []}]}
    assert active_tree_points(specs) == []


def test_active_tree_points_returns_trees_with_points_from_active_set_only() -> None:
    specs = {
        "specialization_groups": [
            {
                "is_active": False,
                "specializations": [
                    {"specialization": {"name": "Destruction", "id": 593}, "spent_points": 10},
                ],
            },
            {
                "is_active": True,
                "specializations": [
                    {"specialization": {"name": "Affliction", "id": 355}, "spent_points": 23},
                    {"specialization": {"name": "Demonology", "id": 354}, "spent_points": 0},
                ],
            },
        ],
    }
    # Inactive set is ignored; zero-point tree is omitted.
    result = active_tree_points(specs)
    assert result == [{"tree_id": 355, "points": 23}]


def test_active_tree_points_handles_missing_spent_points_field() -> None:
    specs = {
        "specialization_groups": [
            {
                "is_active": True,
                "specializations": [
                    {"specialization": {"name": "Fire", "id": 8}},  # no spent_points key
                ],
            },
        ],
    }
    assert active_tree_points(specs) == []


# --- pure ---------------------------------------------------------------------


def test_a_guild_is_read_from_blizzard_or_not_at_all() -> None:
    guild = to_guild_identity(GUILD)
    assert guild is not None and (guild.blizzard_guild_id, guild.slug, guild.faction) == (230059, "topdeadcenter", "ALLIANCE")
    assert to_guild_identity({**GUILD, "slug": "../admin"}) is None
    assert to_guild_identity({**GUILD, "faction": {"type": "NEUTRAL"}}) is None
    assert to_guild_identity({**GUILD, "id": None}) is None
    assert to_guild_identity({**GUILD, "name": "x" * 61}) is None
    assert to_guild_identity(None) is None


def test_a_roster_entry_without_an_id_or_a_sane_rank_is_skipped_and_a_bad_slug_is_kept_by_id() -> None:
    def entry(slug: Any, blizzard_id: Any, rank: Any) -> dict[str, Any]:
        return {"character": {"slug": slug, "id": blizzard_id}, "rank": rank}

    roster = to_roster({"members": [
        entry("tiny-john", 2, 4), entry("bad/slug", 3, 1), entry("no-id", None, 1), entry("no-rank", 4, None),
        entry("too-high", 5, 100), entry("negative", 6, -1),
    ]})
    assert [(m.slug, m.blizzard_character_id, m.rank) for m in roster.members] == [("tiny-john", 2, 4), (None, 3, 1)]
    assert roster.listed == 6
    empty = to_roster({})
    assert (empty.members, empty.listed, empty.entries) == ([], 0, [])


def test_every_roster_entry_is_kept_as_listed_even_the_ones_that_are_skipped_as_members() -> None:
    roster = to_roster({"members": [
        {"character": {"name": "Tiny John", "slug": "tiny-john", "id": 2, "level": 30}, "rank": 4},
        {"character": {"name": "Newbie", "id": None, "level": 3}, "rank": 6},
        {"character": {"name": "Odd Rank", "id": 7, "level": 5}, "rank": GUILD_RANK_MAX + 1},
        "not even a dict",
    ]})
    assert roster.listed == len(roster.entries) == 4
    assert [(e.blizzard_character_id, e.name, e.level, e.rank) for e in roster.entries] == [
        (2, "Tiny John", 30, 4), (None, "Newbie", 3, 6), (7, "Odd Rank", 5, None), (None, None, None, None),
    ]
    assert [m.blizzard_character_id for m in roster.members] == [2]


def test_every_roster_entry_is_a_member_or_unlisted_with_the_reason() -> None:
    def entry(blizzard_id: int | None, name: str) -> GuildRosterEntry:
        return GuildRosterEntry(blizzard_character_id=blizzard_id, name=name, level=1, rank=1)

    entries = [
        entry(1, "Member"), entry(2, "No profile"), entry(None, "No id"), entry(1, "Member again"),
        entry(3, "Elsewhere"), entry(3, "Elsewhere again"), GuildRosterEntry(4, "Bad rank", 1, None),
    ]
    unlisted = unlisted_entries(entries, member_ids={1}, live_ids={1, 3})
    assert [(u.entry.name, u.reason) for u in unlisted] == [
        ("No profile", GuildUnlistedReason.NO_PROFILE),
        ("No id", GuildUnlistedReason.UNREADABLE),
        ("Member again", GuildUnlistedReason.LISTED_TWICE),
        ("Elsewhere", GuildUnlistedReason.PROFILE_ELSEWHERE),
        ("Elsewhere again", GuildUnlistedReason.LISTED_TWICE),
        ("Bad rank", GuildUnlistedReason.UNREADABLE_RANK),
    ]
    assert len(unlisted) + 1 == len(entries)  # one member; nobody is hidden


def test_a_roster_entrys_name_and_level_are_kept_only_when_sane() -> None:
    def entry(name: Any, level: Any) -> dict[str, Any]:
        return {"character": {"name": name, "id": 1, "level": level}, "rank": 1}

    roster = to_roster({"members": [
        entry("x" * 31, 5), entry("  ", 5), entry("Fine", 0), entry("Fine", 101), entry("Fine", "9"), entry(" Padded ", 100),
    ]})
    assert [(e.name, e.level) for e in roster.entries] == [
        (None, 5), (None, 5), ("Fine", None), ("Fine", None), ("Fine", None), ("Padded", 100),
    ]


# --- each look-up ---------------------------------------------------------------


async def test_a_look_up_stores_the_guild_and_joins_it(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    guild = await _guild(db)
    assert (guild.slug, guild.name, guild.faction, guild.last_viewed_at) == ("topdeadcenter", "topdeadcenter", "ALLIANCE", NOW)
    assert (await _character(db, "test-character")).guild_id == guild.id


async def test_only_a_persons_look_up_keeps_a_guild_watched(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW)
    assert (await _guild(db)).last_viewed_at is None
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    later = NOW + timedelta(hours=1)
    await character_store_service.record(make_fetch(), now=later)
    assert (await _guild(db)).last_viewed_at == NOW


async def test_leaving_a_guild_clears_membership_and_rank(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    character = await _character(db, "test-character")
    character.guild_rank = 3
    await db.flush()
    await character_store_service.record(make_fetch(), now=NOW)
    assert (await _character(db, "test-character")).guild_rank == 3  # same guild: rank kept

    await character_store_service.record(make_fetch(guild=OTHER_GUILD), now=NOW)
    moved = await _character(db, "test-character")
    assert moved.guild_id != (await _guild(db)).id and moved.guild_rank is None
    await character_store_service.record(make_fetch(guild=None), now=NOW)
    assert (await _character(db, "test-character")).guild_id is None


async def test_known_recipes_are_stored_and_kept_when_blizzard_fails_to_send_them(
    bound_unit_of_work: AsyncSession,
) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(professions=professions_json((3915, "Brown Linen Shirt"), (2389, "Red Linen Robe"))), now=NOW)
    assert await _known(db, "test-character") == {3915, 2389}
    names = dict((await db.execute(select(WowRecipe.id, WowRecipe.name))).tuples().all())
    assert names == {3915: "Brown Linen Shirt", 2389: "Red Linen Robe"}

    await character_store_service.record(make_fetch(professions=None), now=NOW)
    assert await _known(db, "test-character") == {3915, 2389}

    await character_store_service.record(make_fetch(professions=professions_json((3915, "Brown Linen Shirt"))), now=NOW)
    assert await _known(db, "test-character") == {3915}
    # Another character knowing the same recipe shares its row.
    await character_store_service.record(
        make_fetch("tiny-john", 2, professions=professions_json((3915, "Brown Linen Shirt"))), now=NOW,
    )
    assert await _known(db, "tiny-john") == {3915}


async def test_talent_points_are_stored_and_kept_when_blizzard_fails_to_send_them(
    bound_unit_of_work: AsyncSession,
) -> None:
    db = bound_unit_of_work
    # First fetch: active set has 23 pts in Affliction (355).
    await character_store_service.record(
        make_fetch(specializations=specializations_json((355, "Affliction", 23))), now=NOW,
    )
    character = await _character(db, "test-character")
    assert character.talent_points == [{"tree_id": 355, "points": 23}]

    # Second fetch: Blizzard's /specializations call failed (None) → keep stored value.
    await character_store_service.record(make_fetch(specializations=None), now=NOW)
    await db.refresh(character)
    assert character.talent_points == [{"tree_id": 355, "points": 23}]

    # Third fetch: Blizzard answers with new data → overwrite.
    await character_store_service.record(
        make_fetch(specializations=specializations_json((355, "Affliction", 15), (354, "Demonology", 8))), now=NOW,
    )
    await db.refresh(character)
    assert character.talent_points == [{"tree_id": 355, "points": 15}, {"tree_id": 354, "points": 8}]


async def test_blizzard_updated_at_is_stored_from_last_login_timestamp(
    bound_unit_of_work: AsyncSession,
) -> None:
    db = bound_unit_of_work
    # 2026-11-12 18:00 UTC in milliseconds.
    login_ms = int(NOW.timestamp() * 1000)
    await character_store_service.record(make_fetch(last_login_timestamp=login_ms), now=NOW)
    character = await _character(db, "test-character")
    assert character.blizzard_updated_at == NOW

    # A later fetch without last_login_timestamp keeps the stored one (like talent_points).
    await character_store_service.record(make_fetch(last_login_timestamp=None), now=NOW)
    await db.refresh(character)
    assert character.blizzard_updated_at == NOW


async def test_a_guild_is_due_while_watched_and_stale(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work

    async def due(at: datetime) -> list[str]:
        rows = await guild_repo.due_for_roster(
            db, slug=GUILD_SLUG, viewed_since=at - GUILD_TRACKED_FOR, checked_before=at - GUILD_ROSTER_STALE_AFTER,
        )
        return [guild.slug for guild in rows]

    await character_store_service.record(make_fetch(guild=OTHER_GUILD), now=NOW)  # only the scheduler saw it
    await character_store_service.record(make_fetch("tiny-john", 2), now=NOW, viewed=True)
    assert await due(NOW) == ["topdeadcenter"]

    guild = await _guild(db)
    await guild_repo.record_roster(db, guild.id, 1, NOW, entries=None)
    # Not on the next run, but on the one an hour after (the runs are half an hour apart).
    assert await due(NOW + GUILD_ROSTER_JOB_INTERVAL) == []
    assert await due(NOW + GUILD_ROSTER_REFRESH_EVERY) == ["topdeadcenter"]
    assert await due(NOW + GUILD_TRACKED_FOR + timedelta(minutes=1)) == []


async def test_only_the_operators_guild_is_due_even_when_another_is_watched(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(guild=OTHER_GUILD), now=NOW, viewed=True)
    kwargs = dict(viewed_since=NOW - GUILD_TRACKED_FOR, checked_before=NOW)
    assert await guild_repo.due_for_roster(db, slug=GUILD_SLUG, **kwargs) == []
    assert [g.slug for g in await guild_repo.due_for_roster(db, slug="other-guild", **kwargs)] == ["other-guild"]
    assert await guild_roster_service.refresh_due(now=NOW) == 0


async def test_a_roster_stamped_during_a_run_is_due_on_the_run_an_hour_later(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("test-character", 1, 0)]))
    # However long the run takes, the roster is stamped with the run's start.
    assert await guild_roster_service.refresh_due(now=NOW) == 1
    await db.refresh(guild)
    assert guild.roster_checked_at == NOW
    assert await guild_roster_service.refresh_due(now=NOW + GUILD_ROSTER_JOB_INTERVAL) == 0
    assert await guild_roster_service.refresh_due(now=NOW + GUILD_ROSTER_REFRESH_EVERY) == 1


# --- the roster refresh ----------------------------------------------------------


def _blizzard(
    members: list[tuple[str, int, int]], *, guild: dict[str, Any] = GUILD, guild_status: int = 200,
    roster: dict[str, Any] | None = None,
) -> BlizzardCharacterClient:
    routes: dict[str, Any] = {
        "/data/wow/guild/topdeadcenter": guild,
        "/data/wow/guild/topdeadcenter/roster": roster if roster is not None else {"members": [
            {"character": {"slug": slug, "id": blizzard_id}, "rank": rank} for slug, blizzard_id, rank in members
        ]},
    }
    for slug, blizzard_id, _ in members:
        routes[f"/profile/wow/character/{slug}"] = profile_json(slug, blizzard_id, GUILD)

    def handle(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth.battle.net":
            return httpx.Response(200, json={"access_token": "tok", "expires_in": 86399})
        path = request.url.path
        if guild_status != 200 and path.startswith("/data/wow/guild/"):
            return httpx.Response(guild_status, json={"code": guild_status, "type": f"BLZWEBAPI00000{guild_status}"})
        body = routes.get(path)
        if body is None:
            return httpx.Response(404, json={"code": 404, "type": "BLZWEBAPI00000404"})
        return httpx.Response(200, json=body)

    return BlizzardCharacterClient("id", "secret", BlizzardTokenCache(), transport=httpx.MockTransport(handle))


@pytest.fixture(autouse=True)
def _clean_caches() -> None:
    character_service.clear_caches()


@pytest.fixture(autouse=True)
def _one_member_at_a_time(monkeypatch: pytest.MonkeyPatch) -> None:
    # Every unit of work in a test shares one session, which can't run two
    # transactions at once; production gives each member's write its own.
    monkeypatch.setattr(guild_roster_service, "GUILD_MEMBER_FETCH_CONCURRENCY", 1)


async def _watched_guild_with_test_character(db: AsyncSession) -> WowGuild:
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    return await _guild(db)


async def test_a_refresh_stores_every_member_with_its_rank_and_drops_who_left(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    await character_store_service.record(make_fetch("left-guy", 9), now=NOW)  # stored member no longer on the roster
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("test-character", 1, 0), ("tiny-john", 2, 4)]))

    assert await guild_roster_service.refresh_due(now=NOW) == 1

    await db.refresh(guild)
    assert guild.member_count == 2 and guild.roster_fetched_at is not None and guild.last_error is None
    test, tiny, left = [await _character(db, s) for s in ("test-character", "tiny-john", "left-guy")]
    assert (test.guild_id, test.guild_rank) == (guild.id, 0)
    assert (tiny.guild_id, tiny.guild_rank) == (guild.id, 4)
    assert (left.guild_id, left.guild_rank) == (None, None)
    # The scheduler's look-ups don't keep the guild watched.
    assert guild.last_viewed_at == NOW


async def test_a_guild_blizzard_404s_twice_is_gone_and_its_members_leave(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([], guild_status=404))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    # One 404 can be Blizzard's hiccup: the guild stays until a second one in a row.
    assert guild.gone_at is None and guild.last_error == GUILD_NOT_FOUND_ERROR
    assert (await _character(db, "test-character")).guild_id == guild.id
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    assert guild.gone_at is not None
    assert (await _character(db, "test-character")).guild_id is None


async def test_a_name_given_to_another_guild_marks_ours_gone(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(
        character_service, "new_client", lambda: _blizzard([("tiny-john", 2, 0)], guild={**GUILD, "id": 777}),
    )
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    assert guild.gone_at is not None
    assert (await _character(db, "test-character")).guild_id is None


@pytest.mark.parametrize("failure", ["blizzard_down", "unreadable_roster"])
async def test_a_failed_or_unreadable_refresh_keeps_the_roster(
    failure: str, bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    client = (
        (lambda: _blizzard([], guild_status=503)) if failure == "blizzard_down"
        else (lambda: _blizzard([], roster={"members": "nope"}))
    )
    monkeypatch.setattr(character_service, "new_client", client)
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    assert guild.gone_at is None and guild.last_error is not None and guild.roster_checked_at is not None
    assert (await _character(db, "test-character")).guild_id == guild.id


async def test_a_member_that_fails_is_skipped_and_the_rest_are_stored(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    # tiny-john is on the roster but Blizzard has no profile for it.
    roster = {"members": [
        {"character": {"slug": "test-character", "id": 1}, "rank": 0},
        {"character": {"slug": "tiny-john", "id": 2}, "rank": 4},
    ]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("test-character", 1, 0)], roster=roster))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    assert guild.member_count == 2
    assert (await _character(db, "test-character")).guild_rank == 0
    assert (await db.execute(select(WowCharacter).where(WowCharacter.slug == "tiny-john"))).scalar_one_or_none() is None


async def test_a_partly_unreadable_roster_keeps_the_members_it_lists_by_id(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    roster = {"members": [
        {"character": {"slug": "Test Character!", "id": 1}, "rank": 2},  # a slug we can't use: kept by id
        {"character": {"slug": "tiny-john", "id": 2}, "rank": 4},
    ]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("tiny-john", 2, 4)], roster=roster))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    test = await _character(db, "test-character")
    assert (test.guild_id, test.guild_rank) == (guild.id, 2)


async def test_a_mostly_unreadable_roster_is_not_applied(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    roster = {"members": [{"character": {"slug": "tiny-john", "id": 2}, "rank": 4}, {"bad": 1}, {"bad": 2}]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("tiny-john", 2, 4)], roster=roster))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    assert guild.last_error is not None
    assert (await _character(db, "test-character")).guild_id == guild.id


async def test_members_refreshed_lately_are_not_fetched_and_the_run_keeps_to_its_budget(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    await _watched_guild_with_test_character(db)  # test was stored at NOW: not fetched again
    members = [("test-character", 1, 0), ("tiny-john", 2, 4), ("big-bob", 3, 5)]
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard(members))
    monkeypatch.setattr(guild_roster_service, "GUILD_ROSTER_MAX_MEMBER_FETCHES_PER_RUN", 1)
    fetched: list[str] = []
    real_get = character_lookup_service.get_character

    async def spy(slug: str, *, viewed: bool = True) -> Any:
        fetched.append(slug)
        return await real_get(slug, viewed=viewed)

    monkeypatch.setattr(character_lookup_service, "get_character", spy)
    await guild_roster_service.refresh_due(now=NOW)
    assert fetched == ["tiny-john"]


async def test_members_fetched_during_last_hours_run_are_fetched_again_on_this_one(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    # Last hour's run started at NOW and reached test a few minutes in.
    await character_store_service.record(make_fetch(), now=NOW + timedelta(minutes=5), viewed=True)
    guild = await _guild(db)
    await guild_repo.record_roster(db, guild.id, 1, NOW, entries=None)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("test-character", 1, 0)]))
    fetched: list[str] = []
    real_get = character_lookup_service.get_character

    async def spy(slug: str, *, viewed: bool = True) -> Any:
        fetched.append(slug)
        return await real_get(slug, viewed=viewed)

    monkeypatch.setattr(character_lookup_service, "get_character", spy)
    assert await guild_roster_service.refresh_due(now=NOW + GUILD_ROSTER_REFRESH_EVERY) == 1
    assert fetched == ["test-character"]


async def test_a_guild_failing_unexpectedly_is_recorded_so_it_waits_its_turn(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)

    async def breaks(guild: WowGuild, *, budget: int, now: datetime | None = None) -> GuildRefreshOutcome:
        raise KeyError("a bug")

    monkeypatch.setattr(guild_roster_service, "refresh_guild", breaks)
    assert await guild_roster_service.refresh_due(now=NOW) == 1
    broken = await _guild(db)
    await db.refresh(broken)
    assert broken.last_error is not None and broken.roster_checked_at is not None


async def test_a_429_from_blizzard_still_stamps_the_attempt(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW, viewed=True)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([], guild_status=429))
    assert await guild_roster_service.refresh_due(now=NOW) == 1
    checked = (await db.execute(select(WowGuild).where(WowGuild.roster_checked_at.is_not(None)))).scalars().all()
    assert len(checked) == 1


async def test_a_look_up_served_from_the_cache_still_keeps_the_guild_watched(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    await character_store_service.record(make_fetch(), now=NOW)  # stored by the scheduler only
    assert (await _guild(db)).last_viewed_at is None
    cached = dataclasses.replace(make_fetch(), fresh=False)

    async def from_cache(slug: str) -> CharacterFetch:
        return cached

    monkeypatch.setattr(character_service, "fetch_character", from_cache)
    await character_lookup_service.get_character("test-character")
    guild = await _guild(db)
    await db.refresh(guild)
    assert guild.last_viewed_at is not None


async def test_a_recipe_id_sent_twice_is_stored_once(bound_unit_of_work: AsyncSession) -> None:
    db = bound_unit_of_work
    await recipe_repo.upsert_recipes(db, [(3915, 197, "Brown Linen Shirt"), (3915, 197, "Brown Linen Shirt (old)")])
    assert (await db.execute(select(WowRecipe.name))).scalars().all() == ["Brown Linen Shirt (old)"]


async def test_an_empty_roster_is_refused_by_the_repository(bound_unit_of_work: AsyncSession) -> None:
    guild = await _watched_guild_with_test_character(bound_unit_of_work)
    with pytest.raises(ValueError):
        await character_repo.apply_roster(bound_unit_of_work, guild.id, {})


# --- refresh now ---------------------------------------------------------------------


async def test_refresh_now_refetches_members_older_than_the_cooldown_but_not_newer_ones(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    await character_store_service.record(make_fetch("tiny-john", 2), now=NOW)
    fetched: list[str] = []
    real = character_lookup_service.get_character

    async def spy(slug: str, **kwargs: Any) -> Any:
        fetched.append(slug)
        return await real(slug, **kwargs)

    monkeypatch.setattr(character_lookup_service, "get_character", spy)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard([("test-character", 1, 0), ("tiny-john", 2, 4)]))
    test = await _character(db, "test-character")
    test.checked_at = NOW - timedelta(minutes=1)  # inside the cooldown: not fetched again
    tiny = await _character(db, "tiny-john")
    # Older than the cooldown, yet still fresh to the hourly scheduler.
    tiny.checked_at = NOW - GUILD_REFRESH_COOLDOWN - timedelta(minutes=1)
    await db.flush()

    await guild_roster_service.refresh_now(guild, now=NOW)

    assert fetched == ["tiny-john"]
    await db.refresh(guild)
    assert guild.roster_fetched_at == NOW and guild.member_count == 2 and guild.last_error is None


async def test_refresh_now_records_a_crash_instead_of_raising(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)

    def boom() -> BlizzardCharacterClient:
        raise RuntimeError("bug")

    monkeypatch.setattr(character_service, "new_client", boom)

    await guild_roster_service.refresh_now(guild, now=NOW)

    await db.refresh(guild)
    assert guild.last_error is not None and guild.gone_at is None


# --- the unlisted members ---------------------------------------------------------


def _roster_entry(name: str, blizzard_id: int | None, level: int, rank: int) -> dict[str, Any]:
    return {"character": {"name": name, "slug": name.lower().replace(" ", "-"), "id": blizzard_id, "level": level}, "rank": rank}


# Test and Tiny John have Blizzard profiles (``_blizzard`` serves them); Newbie has none; the last entry has no id.
_ROSTER = {"members": [
    _roster_entry("Test Character", 1, 60, 0), _roster_entry("Tiny John", 2, 30, 4), _roster_entry("Newbie", 3, 4, 6),
    {"character": {"name": "Nameless", "level": 2}, "rank": 5},
]}


def _blizzard_for(roster: dict[str, Any]) -> BlizzardCharacterClient:
    served = [("test-character", 1, 0), ("tiny-john", 2, 4)]
    return _blizzard(served, roster=roster)


async def _page(db: AsyncSession) -> GuildResponse:
    page = await guild_view_service.get_guild("topdeadcenter")
    assert page is not None
    return page


async def test_a_refresh_stores_who_has_no_profile_and_the_page_adds_up_to_blizzards_count(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))

    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    page = await _page(db)
    await db.refresh(guild)
    assert guild.member_count == 4 and page.roster_size == 4  # Blizzard's number, no late joiners
    assert [m.slug for m in page.members] == ["test-character", "tiny-john"]
    # Highest rank first.
    assert [(u.name, u.level, u.rank, u.reason) for u in page.unlisted_members] == [
        ("Nameless", 2, 5, GuildUnlistedReason.UNREADABLE), ("Newbie", 4, 6, GuildUnlistedReason.NO_PROFILE),
    ]


async def test_a_member_who_gains_a_profile_drops_out_of_the_unlisted(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    # Between roster refreshes Newbie is looked up on a page and is stored in the guild.
    await character_store_service.record(make_fetch("new-bie", 3), now=NOW)
    page = await _page(db)
    assert [u.name for u in page.unlisted_members] == ["Nameless"]
    assert page.roster_size == 4

    # And the next roster refresh agrees.
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW + GUILD_ROSTER_REFRESH_EVERY)
    page = await _page(db)
    assert [m.slug for m in page.members] == ["new-bie", "test-character", "tiny-john"]
    assert [u.name for u in page.unlisted_members] == ["Nameless"]
    assert page.roster_size == 4


async def test_a_member_who_leaves_the_guild_is_gone_from_the_roster_and_the_page_still_adds_up(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    without_tiny = {"members": [entry for entry in _ROSTER["members"] if entry["character"]["name"] != "Tiny John"]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(without_tiny))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW + GUILD_ROSTER_REFRESH_EVERY)

    page = await _page(db)
    assert page.roster_size == 3
    assert [m.slug for m in page.members] == ["test-character"]
    assert [u.name for u in page.unlisted_members] == ["Nameless", "Newbie"]


async def test_a_leaver_the_roster_still_lists_and_a_gone_character_are_unlisted_with_their_reasons(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    (await _character(db, "tiny-john")).gone_at = NOW  # Blizzard 404'd the character: no live profile
    test = await _character(db, "test-character")
    test.guild_id = None  # a look-up found a profile that names no guild; the roster still lists him
    await db.flush()

    page = await _page(db)
    assert page.members == []
    assert [(u.name, u.reason) for u in page.unlisted_members] == [
        ("Test Character", GuildUnlistedReason.PROFILE_ELSEWHERE),
        ("Tiny John", GuildUnlistedReason.NO_PROFILE),
        ("Nameless", GuildUnlistedReason.UNREADABLE),
        ("Newbie", GuildUnlistedReason.NO_PROFILE),
    ]
    assert page.roster_size == 4 == len(page.members) + len(page.unlisted_members)


async def test_a_stored_member_with_an_unusable_rank_looked_up_after_the_roster_stamp_is_never_hidden(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    await character_store_service.record(make_fetch("tiny-john", 2), now=NOW)
    test = await _character(db, "test-character")
    test.checked_at = NOW - timedelta(hours=2)
    await db.flush()
    # Test's entry has an unusable rank, so he isn't one of the roster's members: the refresh never fetches him
    # and the apply takes him out of the guild.
    roster = {"members": [_roster_entry("Test Character", 1, 60, 150), _roster_entry("Tiny John", 2, 30, 4)]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(roster))
    real_apply = guild_roster_service._apply_roster

    async def apply_after_a_page_look_up(*args: Any) -> None:
        # The real order: the roster is stamped with the run's start (NOW); a page look-up of Test lands after
        # it and before the apply, so his profile is newer than the roster and names this guild.
        await character_store_service.record(make_fetch(), now=NOW + timedelta(minutes=5))
        await real_apply(*args)

    monkeypatch.setattr(guild_roster_service, "_apply_roster", apply_after_a_page_look_up)

    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    page = await _page(db)
    await db.refresh(guild)
    test = await _character(db, "test-character")
    assert test.checked_at > NOW and test.guild_id is None  # newer than the roster, taken out by the apply
    assert [m.slug for m in page.members] == ["tiny-john"]
    assert [(u.name, u.level, u.rank, u.reason) for u in page.unlisted_members] == [
        ("Test Character", 60, None, GuildUnlistedReason.UNREADABLE_RANK),
    ]
    assert guild.member_count == 2 and page.roster_size == 2 == len(page.members) + len(page.unlisted_members)


async def test_an_id_listed_twice_is_counted_once_and_its_repeat_is_labelled(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    twice = {"members": [_roster_entry("Test Character", 1, 60, 0), _roster_entry("Test Character", 1, 60, 1)]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(twice))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    page = await _page(db)
    assert [m.slug for m in page.members] == ["test-character"]
    assert [(u.name, u.rank, u.reason) for u in page.unlisted_members] == [("Test Character", 1, GuildUnlistedReason.LISTED_TWICE)]
    assert page.roster_size == 2


async def test_unlisted_members_are_sorted_by_rank_then_level_then_name(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    roster = {"members": [
        _roster_entry("Test Character", 1, 60, 0),
        _roster_entry("Zed", 11, 9, 6), _roster_entry("Amy", 12, 3, 6), _roster_entry("Bob", 13, 9, 6),
        _roster_entry("Cat", 14, 1, 5), {"character": {"id": 15}, "rank": 6},
    ]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(roster))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    page = await _page(db)
    assert [u.name for u in page.unlisted_members] == ["Cat", "Bob", "Zed", "Amy", None]


async def test_a_roster_that_does_not_add_up_is_not_stored_and_the_failure_is_recorded(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)
    await db.refresh(guild)
    stored = (guild.member_count, guild.roster_entries, guild.roster_fetched_at)
    tiny_rank = (await _character(db, "tiny-john")).guild_rank
    assert stored[0] == 4 and tiny_rank == 4

    async def stranger_in_guild(*_: Any) -> set[int]:
        return {1, 99}  # a member the roster doesn't list

    monkeypatch.setattr(guild_repo, "member_blizzard_ids", stranger_in_guild)
    smaller = {"members": [_roster_entry("Test Character", 1, 60, 0)]}
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(smaller))

    # The test session is shared, so a savepoint stands in for the unit of work's rollback on an exception.
    with pytest.raises(GuildRosterMismatchError, match="unlisted"):
        async with db.begin_nested():
            await guild_roster_service._apply_roster(guild, to_roster(smaller), NOW + GUILD_ROSTER_REFRESH_EVERY)

    await db.refresh(guild)
    assert (guild.member_count, guild.roster_entries, guild.roster_fetched_at) == stored
    assert (await _character(db, "tiny-john")).guild_rank == tiny_rank

    # Both entry points record it as the guard it is, instead of raising (the shared test session can't
    # roll back, so what they stored isn't asserted here).
    later = NOW + 2 * GUILD_ROSTER_REFRESH_EVERY
    assert await guild_roster_service.refresh_due(now=later) == 1
    await db.refresh(guild)
    assert guild.last_error == GUILD_ROSTER_MISMATCH_ERROR

    guild.last_error = None
    await db.flush()
    await guild_roster_service.refresh_now(guild, now=later + GUILD_REFRESH_COOLDOWN)
    await db.refresh(guild)
    assert guild.last_error == GUILD_ROSTER_MISMATCH_ERROR


async def test_a_member_who_joins_by_look_up_before_the_roster_lists_them_still_adds_up(
    bound_unit_of_work: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    db = bound_unit_of_work
    guild = await _watched_guild_with_test_character(db)
    monkeypatch.setattr(character_service, "new_client", lambda: _blizzard_for(_ROSTER))
    await guild_roster_service.refresh_guild(guild, budget=50, now=NOW)

    # Their own profile names the guild; Blizzard's roster doesn't list them yet.
    await character_store_service.record(make_fetch("late-comer", 77), now=NOW)

    page = await _page(db)
    await db.refresh(guild)
    assert [m.slug for m in page.members] == ["late-comer", "test-character", "tiny-john"]
    assert guild.member_count == 4 and page.roster_size == 5  # Blizzard's 4 plus the joiner
    assert [u.name for u in page.unlisted_members] == ["Nameless", "Newbie"]
