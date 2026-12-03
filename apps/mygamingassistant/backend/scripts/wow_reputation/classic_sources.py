"""Who sells a reputation reward and which creatures give the reputation, per cmangos classic-db.

Classic data, GPL-3.0. ``ClassicSources.vendors`` leaves out two kinds of vendor a
reputation reward needs: quartermasters whose faction is hostile to every race until you
earn the standing (Meilosh of the Timbermaw), and vendors inside an instance (Lokhtos
Darkbargainer in Blackrock Depths). Here a hostile one counts for both sides, and an
instance vendor is named with its instance instead of a map spot.
"""
from __future__ import annotations

from collections import Counter
from collections.abc import Mapping

from scripts.wow_food.recipe_sources import ClassicSources
from scripts.wow_gear.loot import as_int
from scripts.wow_reputation.rewards import KillTarget
from scripts.wow_world_map.coords import ZoneBounds
from scripts.wow_world_map.factions import NEUTRAL, usable_by
from scripts.wow_world_map.map_art import WorldMapArt


class ReputationSources(ClassicSources):
    def __init__(self, zones: list[ZoneBounds], art: WorldMapArt, instance_of: Mapping[int, str]) -> None:
        """``instance_of``: creature id -> the instance it stands in, for creatures with no open-world spawn."""
        super().__init__(zones, art)
        self._instance_of = instance_of

    def reputation_vendors(self, item: int) -> list[list[object]]:
        """``VENDOR_COLUMNS`` rows; an instance vendor has no zone or coordinates and its instance as the subzone."""
        rows: list[list[object]] = []
        for npc_id, (stock, restock) in sorted(self._sold.get(item, {}).items()):
            npc = self._npcs.get(npc_id)
            if npc is None:
                continue
            faction = usable_by(as_int(npc["Faction"]), self._reactions) or NEUTRAL
            head = [npc_id, str(npc["Name"]), str(npc["SubName"] or "")]
            spots = self._places(npc_id)
            for spot in spots:
                self.zone_names[spot.zone.ui_map_id] = spot.zone.name
                rows.append([*head, *spot.as_row(), faction, stock, restock])
            if not spots and npc_id in self._instance_of:
                rows.append([*head, None, self._instance_of[npc_id], None, None, faction, stock, restock])
        rows.sort(key=lambda r: (str(r[1]), str(r[3])))
        return rows

    def kill_target(self, npc_id: int) -> KillTarget | None:
        """Where a creature stands: its most common open-world zone, else its instance; None when never spawned."""
        npc = self._npcs.get(npc_id)
        if npc is None:
            return None
        name, low, high = str(npc["Name"]), as_int(npc["MinLevel"]), as_int(npc["MaxLevel"])
        spots = self._places(npc_id)
        if spots:
            zone = Counter(s.zone.ui_map_id for s in spots).most_common(1)[0][0]
            first = next(s for s in spots if s.zone.ui_map_id == zone)
            self.zone_names[zone] = first.zone.name
            return KillTarget(name, low, high, [zone, round(first.x, 1), round(first.y, 1)], len(spots), "")
        if npc_id in self._instance_of:
            return KillTarget(name, low, high, None, 0, self._instance_of[npc_id])
        return None
