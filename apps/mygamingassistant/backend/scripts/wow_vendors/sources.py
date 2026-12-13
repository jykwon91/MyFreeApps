"""Who sells an item and where (cmangos classic-db, GPL-3.0).

The PvP rank quartermasters stand inside the Champions' Hall (Stormwind) and the
Hall of Legends (Orgrimmar), which are instance maps. Forever sells its PvP sets
for Honor instead of Classic's rank gear, so they are left out as vendors; only
the two halls' doors are kept, as where Classic's quartermasters stood.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

from scripts.wow_gear.loot import as_int
from scripts.wow_reputation.classic_sources import ReputationSources
from scripts.wow_world_map.coords import ZoneBounds
from scripts.wow_world_map.factions import ALLIANCE, HORDE, NEUTRAL, usable_by
from scripts.wow_world_map.map_art import WorldMapArt
from scripts.wow_world_map.placement import place
from scripts.wow_world_map.zones import FOREVER_ONLY_ZONES


@dataclass(frozen=True)
class Hall:
    name: str
    side: str
    # The area trigger that is the hall's door.
    trigger: int


# Map.ID of the two PvP barracks.
HALLS: dict[int, Hall] = {
    449: Hall("Champions' Hall", ALLIANCE, 2532),
    450: Hall("Hall of Legends", HORDE, 2527),
}


class VendorGearSources(ReputationSources):
    def __init__(
        self,
        zones: list[ZoneBounds],
        art: WorldMapArt,
        instance_of: Mapping[int, str],
        hall_npcs: frozenset[int],
        vendor_conditions: Mapping[tuple[int, int], int],
    ) -> None:
        super().__init__(zones, art, instance_of)
        self._hall_npcs = hall_npcs
        self._vendor_conditions = vendor_conditions

    def offers(self, item: int) -> list[tuple[int, int, int, int]]:
        """(npc, stock, restock minutes, condition id) for every vendor of ``item`` a player can find."""
        rows = []
        for npc_id, (stock, restock) in sorted(self._sold.get(item, {}).items()):
            if npc_id in self._hall_npcs or self.side(npc_id) is None or not self._npc_places(npc_id):
                continue
            rows.append((npc_id, stock, restock, self._vendor_conditions.get((npc_id, item), 0)))
        return rows

    def npc_row(self, npc_id: int) -> list[object]:
        """``NPC_COLUMNS``."""
        npc = self._npcs[npc_id]
        return [str(npc["Name"]), str(npc["SubName"] or ""), self.side(npc_id), self._npc_places(npc_id)]

    def doors(self, triggers: list[dict[str, str]]) -> list[list[object]]:
        """``HALL_COLUMNS`` rows: where each PvP hall's door is."""
        by_id = {as_int(t["ID"]): t for t in triggers}
        rows: list[list[object]] = []
        for hall in HALLS.values():
            trigger = by_id[hall.trigger]
            spot = place(
                self._zones, self._art, as_int(trigger["ContinentID"]),
                float(trigger["Pos_0"]), float(trigger["Pos_1"]), exclude=FOREVER_ONLY_ZONES,
            )
            if spot is None:
                raise SystemExit(f"the {hall.name} door is on no zone map")
            self.zone_names[spot.zone.ui_map_id] = spot.zone.name
            rows.append([hall.side, hall.name, *spot.as_row()])
        return rows

    def side(self, npc_id: int) -> str | None:
        """Who the vendor serves ("A" / "H" / "N"), or None when nobody can."""
        npc = self._npcs.get(npc_id)
        if npc is None:
            return None
        side = usable_by(as_int(npc["Faction"]), self._reactions)
        # A quartermaster hostile until the standing is earned (Timbermaw) serves both sides.
        return side or (NEUTRAL if self._is_quartermaster(npc) else None)

    @staticmethod
    def _is_quartermaster(npc: Mapping[str, object]) -> bool:
        return "Quartermaster" in str(npc["SubName"] or "")

    def _npc_places(self, npc_id: int) -> list[list[object]]:
        """``PLACE_COLUMNS`` rows."""
        spots = []
        for spot in self._places(npc_id):
            self.zone_names[spot.zone.ui_map_id] = spot.zone.name
            spots.append(list(spot.as_row()))
        if not spots and npc_id in self._instance_of:
            spots.append([None, self._instance_of[npc_id], None, None])
        return spots
