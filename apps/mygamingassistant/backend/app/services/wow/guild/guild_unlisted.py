"""Which roster entries the page doesn't list as members.

The one rule, used when a roster is applied and every time the page is read: an
entry is listed when its Blizzard character id belongs to a live character stored in
the guild (the page's members), counting each id once. Every other entry is
unlisted, so listed + unlisted is always the roster's size.
"""
from __future__ import annotations

from collections.abc import Collection, Sequence

from app.services.wow.guild.guild_roster_entry import GuildRosterEntry


def unlisted_entries(entries: Sequence[GuildRosterEntry], live_member_ids: Collection[int]) -> list[GuildRosterEntry]:
    seen: set[int] = set()
    unlisted: list[GuildRosterEntry] = []
    for entry in entries:
        blizzard_id = entry.blizzard_character_id
        if blizzard_id is not None and blizzard_id in live_member_ids and blizzard_id not in seen:
            seen.add(blizzard_id)
            continue
        unlisted.append(entry)
    return unlisted
