"""One stored member of a guild, for the guild page's member list and leaderboards."""
from datetime import datetime

from pydantic import BaseModel

from app.schemas.wow.guild.guild_member_baseline_response import GuildMemberBaselineResponse
from app.schemas.wow.guild.guild_member_skill_response import GuildMemberSkillResponse
from app.schemas.wow.guild.guild_member_talent_tree_response import GuildMemberTalentTreeResponse


class GuildMemberResponse(BaseModel):
    slug: str
    name: str
    surname: str
    # Blizzard's class name ("Warlock"); None when the stored sheet has none.
    class_name: str | None
    # The numbers below are from the member's newest stored day; None = Blizzard
    # never sent that number (never 0 for "unknown").
    level: int | None
    item_level: int | None
    honorable_kills: int | None
    killing_blows: int | None
    deaths_from_players: int | None
    total_kills: int | None
    total_deaths: int | None
    # Tracked dungeons with a final-boss kill.
    dungeons_done: int | None
    # Final-boss kills added up (completed runs), and the most-killed boss.
    dungeon_kills: int | None
    top_boss_kills: int | None
    top_boss_dungeon: str | None
    exalted_reputations: int | None
    # What the gains boards count from: the newest stored day at least a week
    # old, else the earliest; None when there is no older day to count from.
    baseline: GuildMemberBaselineResponse | None
    # From the newest stored day that has professions; [] when none is stored.
    professions: list[GuildMemberSkillResponse]
    # Active talent trees with spent points; None when never fetched / call failed.
    talents: list[GuildMemberTalentTreeResponse] | None
    # 0 = guild master; None until the roster refresh has ranked the member.
    rank: int | None
    # When the member's character was last fetched from Blizzard.
    refreshed_at: datetime
    # When Blizzard's snapshot of this character was last taken (their last log-out).
    # None for characters fetched before migration 0058, or when Blizzard omitted the field.
    blizzard_updated_at: datetime | None
