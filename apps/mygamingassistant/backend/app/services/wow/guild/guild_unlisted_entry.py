"""A roster entry the page doesn't list as a member."""
from __future__ import annotations

from dataclasses import dataclass

from app.services.wow.guild.guild_roster_entry import GuildRosterEntry


@dataclass(frozen=True)
class GuildUnlistedEntry:
    entry: GuildRosterEntry
    # Blizzard listed this character id more than once; only its first entry can be a member.
    listed_twice: bool
