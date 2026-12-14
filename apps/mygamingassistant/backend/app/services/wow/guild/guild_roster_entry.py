"""One entry exactly as Blizzard's guild roster listed it, readable or not."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class GuildRosterEntry:
    # Every field is None when the entry didn't carry a usable value.
    blizzard_character_id: int | None
    name: str | None
    level: int | None
    rank: int | None
