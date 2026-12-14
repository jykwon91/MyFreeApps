"""A stored ``WowGuild``, its member rows and their skills → ``GuildResponse``."""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence

from app.core.wow_character import CLASS_NAMES_BY_ID
from app.core.wow_guild import GUILD_GAINS_WINDOW_DAYS, GUILD_REFRESH_COOLDOWN, GUILD_SLUG
from app.models.wow.guild import WowGuild
from app.repositories.wow.guild_member_row import GuildMemberRow
from app.repositories.wow.guild_member_skill_row import GuildMemberSkillRow
from app.repositories.wow.guild_milestone_row import GuildMilestoneRow
from app.schemas.wow.guild.guild_member_baseline_response import GuildMemberBaselineResponse
from app.schemas.wow.guild.guild_member_response import GuildMemberResponse
from app.schemas.wow.guild.guild_member_skill_response import GuildMemberSkillResponse
from app.schemas.wow.guild.guild_member_talent_tree_response import GuildMemberTalentTreeResponse
from app.schemas.wow.guild.guild_milestone_response import GuildMilestoneResponse
from app.schemas.wow.guild.guild_response import GuildResponse
from app.schemas.wow.guild.guild_unlisted_member_response import GuildUnlistedMemberResponse
from app.services.wow.guild.guild_unlisted_entry import GuildUnlistedEntry


def _baseline(row: GuildMemberRow) -> GuildMemberBaselineResponse | None:
    if row.baseline_day is None:
        return None
    return GuildMemberBaselineResponse(
        day=row.baseline_day,
        level=row.baseline_level,
        honorable_kills=row.baseline_honorable_kills,
        killing_blows=row.baseline_killing_blows,
        total_kills=row.baseline_total_kills,
        dungeons_done=row.baseline_dungeons_done,
    )


def _unlisted_responses(unlisted: Sequence[GuildUnlistedEntry]) -> list[GuildUnlistedMemberResponse]:
    """Highest rank first (guild master = 0), then highest level, then name; what's unknown last."""
    ordered = sorted(
        unlisted,
        key=lambda u: (
            u.entry.rank is None, u.entry.rank or 0,
            u.entry.level is None, -(u.entry.level or 0),
            u.entry.name is None, (u.entry.name or "").casefold(),
        ),
    )
    return [
        GuildUnlistedMemberResponse(name=u.entry.name, level=u.entry.level, rank=u.entry.rank, listed_twice=u.listed_twice)
        for u in ordered
    ]


def _roster_size(guild: WowGuild, rows: Sequence[GuildMemberRow], unlisted: Sequence[GuildUnlistedEntry] | None) -> int | None:
    """The members on the page plus the unlisted entries, when the roster's entries are known.

    A member whose own profile names the guild joins it before Blizzard's roster lists them (the
    profile wins until the next roster refresh), so they count as part of the roster here: the
    page always adds up. Otherwise (no entries stored yet, or a gone guild) the stored count.
    """
    if unlisted is None or guild.gone_at is not None:
        return guild.member_count
    return len(rows) + len(unlisted)


def to_guild_response(
    guild: WowGuild,
    rows: Sequence[GuildMemberRow],
    skills: Sequence[GuildMemberSkillRow],
    milestones: Sequence[GuildMilestoneRow],
    unlisted: Sequence[GuildUnlistedEntry] | None,
) -> GuildResponse:
    gone = guild.gone_at is not None
    refresh_failed = guild.last_error is not None and not gone
    skills_by_slug: defaultdict[str, list[GuildMemberSkillResponse]] = defaultdict(list)
    for skill in skills:
        skills_by_slug[skill.slug].append(
            GuildMemberSkillResponse(id=skill.profession_id, skill=skill.skill, max_skill=skill.max_skill)
        )
    return GuildResponse(
        slug=guild.slug,
        name=guild.name,
        faction=guild.faction.lower(),
        roster_size=_roster_size(guild, rows, unlisted),
        roster_updated_at=guild.roster_fetched_at,
        unlisted_members=_unlisted_responses(unlisted or []),
        refresh_failed=refresh_failed,
        refresh_failed_at=guild.last_error_at if refresh_failed else None,
        can_refresh=guild.slug == GUILD_SLUG and not gone,
        refresh_available_at=None if guild.roster_checked_at is None else guild.roster_checked_at + GUILD_REFRESH_COOLDOWN,
        gone=gone,
        gains_window_days=GUILD_GAINS_WINDOW_DAYS,
        members=[
            GuildMemberResponse(
                slug=row.slug,
                name=row.name,
                surname=row.surname,
                class_name=CLASS_NAMES_BY_ID.get(row.class_id),
                level=row.level,
                item_level=row.item_level,
                honorable_kills=row.honorable_kills,
                killing_blows=row.killing_blows,
                deaths_from_players=row.deaths_from_players,
                total_kills=row.total_kills,
                total_deaths=row.total_deaths,
                dungeons_done=row.dungeons_done,
                dungeon_kills=row.dungeon_kills,
                top_boss_kills=row.top_boss_kills,
                top_boss_dungeon=row.top_boss_dungeon,
                exalted_reputations=row.exalted_reputations,
                baseline=_baseline(row),
                professions=skills_by_slug.get(row.slug, []),
                talents=(
                    None if row.talent_points is None
                    else [GuildMemberTalentTreeResponse(tree_id=t["tree_id"], points=t["points"]) for t in row.talent_points]
                ),
                rank=row.rank,
                refreshed_at=row.fetched_at,
                blizzard_updated_at=row.blizzard_updated_at,
            )
            for row in rows
        ],
        milestones=[
            GuildMilestoneResponse(key=m.milestone_key, slug=m.slug, first_seen_day=m.first_seen_day) for m in milestones
        ],
    )
