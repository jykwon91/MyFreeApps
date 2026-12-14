"""Which roster entries the page doesn't list as members.

The one rule, used when a roster is applied and every time the page is read. An
entry is listed when its Blizzard character id belongs to a live character stored
in the guild (the page's members), each id once. A character whose own profile
says they are no longer in this guild (``left_ids``: live, stored, not a member)
is not unlisted either: the profile wins both ways, as it does for a member who
joins. Every other entry is unlisted, so for a roster applied now
listed + unlisted is the roster's size, and between refreshes the page's size is
its members plus these.
"""
from __future__ import annotations

from collections.abc import Collection, Sequence

from app.services.wow.guild.guild_roster_entry import GuildRosterEntry
from app.services.wow.guild.guild_unlisted_entry import GuildUnlistedEntry


def unlisted_entries(
    entries: Sequence[GuildRosterEntry], member_ids: Collection[int], left_ids: Collection[int] = frozenset(),
) -> list[GuildUnlistedEntry]:
    seen: set[int] = set()
    unlisted: list[GuildUnlistedEntry] = []
    for entry in entries:
        blizzard_id = entry.blizzard_character_id
        if blizzard_id is None:
            unlisted.append(GuildUnlistedEntry(entry, listed_twice=False))
            continue
        twice = blizzard_id in seen
        seen.add(blizzard_id)
        if blizzard_id in left_ids or (blizzard_id in member_ids and not twice):
            continue
        unlisted.append(GuildUnlistedEntry(entry, listed_twice=twice))
    return unlisted
