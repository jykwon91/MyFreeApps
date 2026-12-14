"""``GuildRosterEntry`` ⇄ the JSON stored in ``wow_guild.roster_entries``.

Stored as ``{"fetched_at": <the roster's roster_fetched_at>, "entries": [...]}``. The entries
are only read back while ``fetched_at`` is still the guild's ``roster_fetched_at``: a roster
stored by code that doesn't keep entries moves ``roster_fetched_at`` on, so stale names are
never shown.
"""
from __future__ import annotations

from collections.abc import Sequence
import logging
from datetime import datetime
from typing import Any

from app.services.wow.character.character_json import as_dict, as_int, as_list, as_str
from app.services.wow.guild.guild_roster_entry import GuildRosterEntry

logger = logging.getLogger(__name__)


def entries_to_json(entries: Sequence[GuildRosterEntry], fetched_at: datetime) -> dict[str, Any]:
    return {
        "fetched_at": fetched_at.isoformat(),
        "entries": [{"id": e.blizzard_character_id, "name": e.name, "level": e.level, "rank": e.rank} for e in entries],
    }


def entries_from_json(raw: Any, fetched_at: datetime | None) -> list[GuildRosterEntry] | None:
    """The stored entries, or None when there are none for the roster fetched at ``fetched_at``."""
    data = as_dict(raw)
    stamp = as_str(data.get("fetched_at"))
    if fetched_at is None or stamp is None:
        return None
    try:
        stored_at = datetime.fromisoformat(stamp)
    except ValueError:
        return None
    if stored_at != fetched_at:
        logger.warning("Stored roster entries are from %s, not the roster fetched at %s: ignored", stored_at, fetched_at)
        return None
    return [
        GuildRosterEntry(
            blizzard_character_id=as_int(as_dict(item).get("id")),
            name=as_str(as_dict(item).get("name")),
            level=as_int(as_dict(item).get("level")),
            rank=as_int(as_dict(item).get("rank")),
        )
        for item in as_list(data.get("entries"))
    ]
