"""Which side each reputation belongs to, so its rewards are locked to that side.

Blizzard's Game Data API names it (``reputation-faction/{id}`` ``player_faction``).
Where the API names none (Kirin Tor, Earthen Ring) or lacks the faction, the
client's ``Faction`` race masks decide (``rewards.faction_side``).
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any, Protocol

from scripts.wow_reputation.factions import player_side
from scripts.wow_reputation.rewards import ITEM_COLUMNS, Row, faction_side


class GameData(Protocol):
    def find(self, path: str) -> dict[str, Any] | None: ...


def faction_sides(api: GameData, faction_rows: Mapping[int, Row], faction_ids: Iterable[int]) -> dict[int, str | None]:
    """Faction id -> ``alliance`` / ``horde``; None when both sides may earn it."""
    sides: dict[int, str | None] = {}
    for faction_id in sorted(faction_ids):
        answer = api.find(f"/data/wow/reputation-faction/{faction_id}") or {}
        sides[faction_id] = player_side(answer) or faction_side(faction_rows[faction_id])
    return sides


def lock_to_faction(rows: Iterable[list[Any]], sides: Mapping[int, str | None]) -> list[list[Any]]:
    """Reward rows (``ITEM_COLUMNS``) with the faction's side where the item itself names none."""
    faction_at, side_at = ITEM_COLUMNS.index("faction"), ITEM_COLUMNS.index("side")
    return [[*row[:side_at], row[side_at] or sides[row[faction_at]], *row[side_at + 1:]] for row in rows]
