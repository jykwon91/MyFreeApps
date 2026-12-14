"""A stored WoW Forever guild and its members, as the guild page shows it."""
from datetime import datetime

from pydantic import BaseModel

from app.schemas.wow.guild.guild_member_response import GuildMemberResponse
from app.schemas.wow.guild.guild_milestone_response import GuildMilestoneResponse
from app.schemas.wow.guild.guild_unlisted_member_response import GuildUnlistedMemberResponse


class GuildResponse(BaseModel):
    slug: str
    name: str
    # alliance / horde
    faction: str
    # Blizzard's roster count at the last refresh, plus members whose own profile (fetched since) says they joined,
    # minus those whose newer profile says they left; None before the first refresh. Whenever the roster's entries
    # are known it is exactly len(members) + len(unlisted_members).
    roster_size: int | None
    roster_updated_at: datetime | None
    # Roster entries with no member on the page, from the roster at roster_updated_at (rank, then level, then name).
    # Empty when the entries aren't known; otherwise members + unlisted_members == roster_size.
    unlisted_members: list[GuildUnlistedMemberResponse]
    # The last roster refresh failed; the members shown are from roster_updated_at.
    refresh_failed: bool
    # When the last failed refresh happened (set while refresh_failed); it changes with each failed try.
    refresh_failed_at: datetime | None
    # This guild has a "Refresh now" button (only the operator's own guild does).
    can_refresh: bool
    # "Refresh now" works from this moment on; None when no one has asked for the roster yet.
    refresh_available_at: datetime | None
    # Blizzard no longer has this guild.
    gone: bool
    # The gains boards' window: each member's baseline is their newest stored
    # day at least this many days old (else their earliest).
    gains_window_days: int
    members: list[GuildMemberResponse]
    # Milestones someone was first to reach, earliest first; none for a gone guild.
    milestones: list[GuildMilestoneResponse]
