"""WowGuild repository — stored WoW Forever guilds.

Standalone functions like the other MGA repositories. The caller owns the
transaction; these only flush.
"""
from __future__ import annotations

import uuid
from collections.abc import Collection, Sequence
from datetime import date, datetime
from typing import Any

from sqlalchemy import ColumnElement, case, func, or_, select, true, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased
from sqlalchemy.sql.selectable import Lateral

from app.models.wow.character import WowCharacter
from app.models.wow.character_daily_metric import WowCharacterDailyMetric
from app.models.wow.character_profession_skill import WowCharacterProfessionSkill
from app.models.wow.character_reputation import WowCharacterReputation
from app.models.wow.faction import WowFaction
from app.models.wow.guild import WowGuild
from app.repositories.wow.guild_faction_row import GuildFactionRow
from app.repositories.wow.guild_help_row import GuildHelpRow
from app.repositories.wow.guild_member_row import GuildMemberRow
from app.repositories.wow.guild_member_skill_row import GuildMemberSkillRow
from app.repositories.wow.guild_standing_row import GuildStandingRow


async def upsert(
    db: AsyncSession, *, blizzard_guild_id: int, slug: str, name: str, faction: str, at: datetime, viewed: bool,
) -> uuid.UUID:
    """Insert or refresh the guild Blizzard reported; returns its id.

    ``viewed`` (a member was looked up on a page) stamps ``last_viewed_at``,
    which is what keeps a guild's roster refreshed. A different live guild
    stored under the slug is marked gone first (Blizzard gave the name away):
    one conditional UPDATE, so Postgres re-checks it after any row-lock wait.

    Two *new* guilds under one slug stored at the same moment would make the
    second insert fail ``uq_wowguild_slug_live`` (the look-up still serves its
    page and logs it); the next look-up stores it.
    """
    await db.execute(
        update(WowGuild)
        .where(WowGuild.slug == slug, WowGuild.gone_at.is_(None), WowGuild.blizzard_guild_id != blizzard_guild_id)
        .values(gone_at=at)
    )
    table = WowGuild.__table__
    viewed_at = at if viewed else None
    stmt = pg_insert(table).values(
        blizzard_guild_id=blizzard_guild_id, slug=slug, name=name, faction=faction, last_viewed_at=viewed_at,
    )
    refreshed: dict[str, object] = {"slug": slug, "name": name, "faction": faction, "gone_at": None, "updated_at": at}
    if viewed:
        refreshed["last_viewed_at"] = at
    stmt = stmt.on_conflict_do_update(
        index_elements=[table.c.blizzard_guild_id], set_=refreshed,
    ).returning(table.c.id)
    return (await db.execute(stmt)).scalar_one()


async def touch_viewed(db: AsyncSession, blizzard_guild_id: int, at: datetime) -> None:
    """A person looked up a member (served from the cache): keep the guild watched."""
    await db.execute(
        update(WowGuild)
        .where(WowGuild.blizzard_guild_id == blizzard_guild_id, WowGuild.gone_at.is_(None))
        .values(last_viewed_at=at)
    )


async def due_for_roster(
    db: AsyncSession, *, slug: str, viewed_since: datetime, checked_before: datetime,
) -> list[WowGuild]:
    """The live guild ``slug`` (at most one: a slug is unique among live guilds), if someone
    looked at it since ``viewed_since`` and its roster wasn't asked for since ``checked_before``."""
    result = await db.execute(
        select(WowGuild)
        .where(
            WowGuild.slug == slug,
            WowGuild.gone_at.is_(None),
            WowGuild.last_viewed_at >= viewed_since,
            or_(WowGuild.roster_checked_at.is_(None), WowGuild.roster_checked_at < checked_before),
        )
    )
    return list(result.scalars())


async def record_roster(
    db: AsyncSession, guild_id: uuid.UUID, member_count: int, at: datetime, *, entries: dict[str, Any] | None,
) -> None:
    """``entries`` (``entries_to_json``; None = the roster's entries aren't known) always replace the stored ones."""
    await db.execute(
        update(WowGuild)
        .where(WowGuild.id == guild_id)
        .values(
            member_count=member_count, roster_entries=entries, roster_fetched_at=at, roster_checked_at=at,
            last_error=None, last_error_at=None,
        )
    )


async def claim_refresh(
    db: AsyncSession, guild_id: uuid.UUID, *, at: datetime, claimable_before: datetime,
) -> bool:
    """Take the right to refresh a live guild now: stamp ``roster_checked_at`` with ``at`` unless it
    was asked for since ``claimable_before``. One atomic UPDATE, so two clicks (or two workers)
    can't both win."""
    result = await db.execute(
        update(WowGuild)
        .where(
            WowGuild.id == guild_id,
            WowGuild.gone_at.is_(None),
            or_(WowGuild.roster_checked_at.is_(None), WowGuild.roster_checked_at <= claimable_before),
        )
        .values(roster_checked_at=at)
        .returning(WowGuild.id)
    )
    return result.scalar_one_or_none() is not None


async def record_error(db: AsyncSession, guild_id: uuid.UUID, message: str, at: datetime) -> None:
    await db.execute(
        update(WowGuild)
        .where(WowGuild.id == guild_id)
        .values(roster_checked_at=at, last_error=message, last_error_at=at)
    )


async def mark_gone(db: AsyncSession, guild_id: uuid.UUID, at: datetime) -> None:
    """Blizzard has no such guild: mark it gone and its stored members guildless."""
    await db.execute(update(WowGuild).where(WowGuild.id == guild_id).values(gone_at=at, roster_checked_at=at))
    await db.execute(
        update(WowCharacter).where(WowCharacter.guild_id == guild_id).values(guild_id=None, guild_rank=None)
    )


async def get_by_slug(db: AsyncSession, slug: str) -> WowGuild | None:
    """The live guild with this slug, else the one that most recently had it."""
    result = await db.execute(
        select(WowGuild)
        .where(WowGuild.slug == slug)
        .order_by(WowGuild.gone_at.desc().nulls_first())
        .limit(1)
    )
    return result.scalar_one_or_none()


def _live_members(guild_id: uuid.UUID) -> tuple[ColumnElement[bool], ...]:
    """What makes a character one of the guild's members on the page (shared by every query that counts them)."""
    return (WowCharacter.guild_id == guild_id, WowCharacter.gone_at.is_(None))


async def member_blizzard_ids(db: AsyncSession, guild_id: uuid.UUID) -> set[int]:
    """The Blizzard ids of the members ``members`` returns (for the roster apply, which has no member rows)."""
    result = await db.execute(select(WowCharacter.blizzard_character_id).where(*_live_members(guild_id)))
    return set(result.scalars())


async def live_character_ids(db: AsyncSession, blizzard_character_ids: Collection[int]) -> set[int]:
    """The Blizzard ids among these of live stored characters, in any guild or none."""
    if not blizzard_character_ids:
        return set()
    result = await db.execute(
        select(WowCharacter.blizzard_character_id).where(
            WowCharacter.blizzard_character_id.in_(list(blizzard_character_ids)),
            WowCharacter.gone_at.is_(None),
        )
    )
    return set(result.scalars())


async def members(db: AsyncSession, guild_id: uuid.UUID, *, gains_since: date) -> list[GuildMemberRow]:
    """The guild's live stored members, each with its newest day's numbers and a gains baseline.

    The newest day is one index read per member (``(character_id, day)``,
    backwards) — never a sort over the 400 days of history kept.

    The baseline is the member's newest day at or before ``gains_since``, else
    their earliest day — always older than their newest day, and only for a
    member whose newest day is after ``gains_since`` (nobody looked up in the
    window gained nothing we saw).
    """
    m = WowCharacterDailyMetric
    later = aliased(WowCharacterDailyMetric)
    newest_day = (
        select(func.max(later.day)).where(later.character_id == WowCharacter.id).correlate(WowCharacter).scalar_subquery()
    )
    baseline = (
        select(
            m.day.label("baseline_day"),
            m.level.label("baseline_level"),
            m.honorable_kills.label("baseline_honorable_kills"),
            m.killing_blows.label("baseline_killing_blows"),
            m.total_kills.label("baseline_total_kills"),
            m.dungeons_done.label("baseline_dungeons_done"),
        )
        .where(m.character_id == WowCharacter.id, m.day < newest_day, newest_day > gains_since)
        # Days in the window's past first, newest of them; else the earliest day.
        .order_by(case((m.day <= gains_since, m.day), else_=None).desc().nulls_last(), m.day.asc())
        .limit(1)
        .lateral()
    )
    newest = (
        select(
            m.level, m.item_level, m.honorable_kills, m.killing_blows, m.deaths_from_players,
            m.total_kills, m.total_deaths, m.dungeons_done, m.dungeon_kills, m.top_boss_kills, m.top_boss_dungeon,
            m.exalted_reputations,
        )
        .where(m.character_id == WowCharacter.id)
        .order_by(m.day.desc())
        .limit(1)
        .lateral()
    )
    result = await db.execute(
        select(
            WowCharacter.blizzard_character_id,
            WowCharacter.slug,
            WowCharacter.name,
            WowCharacter.surname,
            WowCharacter.class_id,
            WowCharacter.guild_rank.label("rank"),
            WowCharacter.fetched_at,
            *newest.c,
            *baseline.c,
            WowCharacter.talent_points,
            WowCharacter.blizzard_updated_at,
        )
        .select_from(WowCharacter)
        .outerjoin(newest, true())
        .outerjoin(baseline, true())
        .where(*_live_members(guild_id))
        .order_by(WowCharacter.slug)
    )
    return [GuildMemberRow(**row._mapping) for row in result.all()]


async def member_skills(
    db: AsyncSession, guild_id: uuid.UUID, *, slugs: Sequence[str] | None = None,
) -> list[GuildMemberSkillRow]:
    """The live stored members' profession skills, each from the member's newest day that has any.

    A day whose professions call failed stores no skills, so the newest day with
    skills — not the newest day — holds the member's latest known professions.
    ``slugs`` limits it to those members (the recipe search's crafters).
    """
    m = WowCharacterDailyMetric
    skill = WowCharacterProfessionSkill
    newest_with_skills = (
        select(m.id)
        .where(m.character_id == WowCharacter.id, select(skill.id).where(skill.daily_metric_id == m.id).exists())
        .order_by(m.day.desc())
        .limit(1)
        .lateral()
    )
    stmt = (
        select(WowCharacter.slug, skill.profession_id, skill.skill, skill.max_skill)
        .select_from(WowCharacter)
        .join(newest_with_skills, true())
        .join(skill, skill.daily_metric_id == newest_with_skills.c.id)
        .where(WowCharacter.guild_id == guild_id, WowCharacter.gone_at.is_(None))
        .order_by(WowCharacter.slug, skill.profession_id)
    )
    if slugs is not None:
        stmt = stmt.where(WowCharacter.slug.in_(slugs))
    result = await db.execute(stmt)
    return [GuildMemberSkillRow(*row) for row in result.all()]


def _newest_with_reputations() -> Lateral:
    """Per live member (LATERAL on WowCharacter): their newest daily row that has reputations.

    A day whose reputations call failed stores none, so the newest day with
    standings — not the newest day — holds the member's latest known ones.
    """
    m = WowCharacterDailyMetric
    rep = WowCharacterReputation
    return (
        select(m.id)
        .where(m.character_id == WowCharacter.id, select(rep.id).where(rep.daily_metric_id == m.id).exists())
        .order_by(m.day.desc())
        .limit(1)
        .lateral()
    )


async def member_factions(db: AsyncSession, guild_id: uuid.UUID) -> list[GuildFactionRow]:
    """The factions live members have met, each with how many have, most first then by name."""
    rep = WowCharacterReputation
    newest = _newest_with_reputations()
    members = func.count().label("members")
    result = await db.execute(
        select(WowFaction.id, WowFaction.name, members)
        .select_from(WowCharacter)
        .join(newest, true())
        .join(rep, rep.daily_metric_id == newest.c.id)
        .join(WowFaction, WowFaction.id == rep.faction_id)
        .where(WowCharacter.guild_id == guild_id, WowCharacter.gone_at.is_(None))
        .group_by(WowFaction.id, WowFaction.name)
        .order_by(members.desc(), WowFaction.name, WowFaction.id)
    )
    return [GuildFactionRow(**row._mapping) for row in result.all()]


async def member_sheets(db: AsyncSession, guild_id: uuid.UUID) -> list[GuildHelpRow]:
    """The live stored members' character sheets, including their talent tree points."""
    # WowCharacter.sheet is deferred on the ORM model, but explicit column selects always load.
    result = await db.execute(
        select(
            WowCharacter.slug,
            WowCharacter.class_id,
            WowCharacter.sheet,
            WowCharacter.sheet_version,
            WowCharacter.talent_points,
        )
        .where(*_live_members(guild_id))
        .order_by(WowCharacter.slug)
    )
    return [GuildHelpRow(*row) for row in result.all()]


async def member_ids_by_slug(db: AsyncSession, guild_id: uuid.UUID) -> dict[str, uuid.UUID]:
    """The live stored members' character ids (a slug is unique among live characters)."""
    result = await db.execute(select(WowCharacter.slug, WowCharacter.id).where(*_live_members(guild_id)))
    return {slug: character_id for slug, character_id in result.all()}


async def faction_standings(db: AsyncSession, guild_id: uuid.UUID, faction_id: int) -> list[GuildStandingRow]:
    """Each live member's standing with the faction, from their newest day that has reputations."""
    rep = WowCharacterReputation
    newest = _newest_with_reputations()
    result = await db.execute(
        select(WowCharacter.slug, rep.tier, rep.value, rep.max)
        .select_from(WowCharacter)
        .join(newest, true())
        .join(rep, (rep.daily_metric_id == newest.c.id) & (rep.faction_id == faction_id))
        .where(*_live_members(guild_id))
        .order_by(WowCharacter.slug)
    )
    return [GuildStandingRow(**row._mapping) for row in result.all()]
