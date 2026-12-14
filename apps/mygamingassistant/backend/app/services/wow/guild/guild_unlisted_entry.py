"""A roster entry the page doesn't list as a member, and why."""
from __future__ import annotations

from dataclasses import dataclass

from app.core.wow_guild_unlisted_reason import GuildUnlistedReason
from app.services.wow.guild.guild_roster_entry import GuildRosterEntry


@dataclass(frozen=True)
class GuildUnlistedEntry:
    entry: GuildRosterEntry
    reason: GuildUnlistedReason
