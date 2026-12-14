"""``GuildRosterEntry`` ⇄ the JSON stored in ``wow_guild.roster_entries``."""
from __future__ import annotations

from collections.abc import Sequence
from typing import Any

from app.services.wow.character.character_json import as_dict, as_int, as_list, as_str
from app.services.wow.guild.guild_roster_entry import GuildRosterEntry


def entries_to_json(entries: Sequence[GuildRosterEntry]) -> list[dict[str, Any]]:
    return [
        {"id": e.blizzard_character_id, "name": e.name, "level": e.level, "rank": e.rank} for e in entries
    ]


def entries_from_json(raw: Any) -> list[GuildRosterEntry]:
    """The stored entries; an empty list for a guild whose roster was stored before they were kept."""
    return [
        GuildRosterEntry(
            blizzard_character_id=as_int(as_dict(item).get("id")),
            name=as_str(as_dict(item).get("name")),
            level=as_int(as_dict(item).get("level")),
            rank=as_int(as_dict(item).get("rank")),
        )
        for item in as_list(raw)
    ]
