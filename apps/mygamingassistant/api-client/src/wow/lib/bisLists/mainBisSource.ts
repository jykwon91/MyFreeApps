import type { WowClassId } from "../../data/classes";
import { questOpenTo } from "../../gear/gearFilters";
import type { GearData } from "../../types/gearData";
import type { GearSource } from "../../types/gearSource";
import type { PlayerFaction } from "../../types/worldMap";

/**
 * The one source a list row names: the first the player can use (crafted are
 * listed first in the data), else the first at all; null when nothing is known.
 * The item page has the full list.
 */
export function mainBisSource(gear: GearData, itemId: number, classId: WowClassId, faction: PlayerFaction): GearSource | null {
  const all = gear.sources.get(itemId) ?? [];
  return all.find((s) => questOpenTo(s, classId, faction)) ?? all[0] ?? null;
}
