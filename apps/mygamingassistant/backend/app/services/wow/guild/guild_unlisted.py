"""Which roster entries the page doesn't list as members, and why.

The roster's entries are the truth for who is on the roster, and nobody is ever
hidden: every entry is either a member the page lists or an unlisted entry, so
members + unlisted is the roster's size on every path (applying a roster and reading
the page). An entry is a member when its Blizzard character id belongs to a live
character stored in the guild, each id once. Every other entry is unlisted, with the
reason: no stored live character has the id (``NO_PROFILE``); one does but its own
profile doesn't place it in this guild (``PROFILE_ELSEWHERE``); the entry has no id
(``UNREADABLE``); the entry has an id but no usable rank, so apply can't place it
(``UNREADABLE_RANK``); or the id is a repeat (``LISTED_TWICE``).
"""
from __future__ import annotations

from collections.abc import Collection, Sequence

from app.core.wow_guild_unlisted_reason import GuildUnlistedReason
from app.services.wow.guild.guild_roster_entry import GuildRosterEntry
from app.services.wow.guild.guild_unlisted_entry import GuildUnlistedEntry


def unlisted_entries(
    entries: Sequence[GuildRosterEntry], member_ids: Collection[int], live_ids: Collection[int],
) -> list[GuildUnlistedEntry]:
    """``member_ids``: live characters stored in this guild; ``live_ids``: live stored characters in any guild or none."""
    seen: set[int] = set()
    unlisted: list[GuildUnlistedEntry] = []
    for entry in entries:
        blizzard_id = entry.blizzard_character_id
        if blizzard_id is None:
            unlisted.append(GuildUnlistedEntry(entry, GuildUnlistedReason.UNREADABLE))
            continue
        twice = blizzard_id in seen
        seen.add(blizzard_id)
        if twice:
            unlisted.append(GuildUnlistedEntry(entry, GuildUnlistedReason.LISTED_TWICE))
        elif blizzard_id in member_ids:
            continue
        elif entry.rank is None:
            unlisted.append(GuildUnlistedEntry(entry, GuildUnlistedReason.UNREADABLE_RANK))
        elif blizzard_id in live_ids:
            unlisted.append(GuildUnlistedEntry(entry, GuildUnlistedReason.PROFILE_ELSEWHERE))
        else:
            unlisted.append(GuildUnlistedEntry(entry, GuildUnlistedReason.NO_PROFILE))
    return unlisted
