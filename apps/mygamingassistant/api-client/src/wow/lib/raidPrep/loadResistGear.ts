import { PRE_BIS_CHOICES_PER_SLOT } from "../../data/preBis/preBisConfig";
import { rankPreRaid } from "../../gear/rankGear";
import { loadPreBisSlots } from "../preBis/loadPreBisSlots";
import type { ClientItem } from "../../types/clientItem";
import type { GearData } from "../../types/gearData";
import type { GearSettings } from "../../types/gearSettings";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";

const fireResistance = (item: ClientItem): number => (item.stats.fire_resistance ?? 0) + (item.stats.all_resistance ?? 0);

/**
 * Per slot, the pre-raid item with the most fire resistance the class can wear and get. Shaped as a
 * plan (without enchants) so the Pre-raid BiS page's "how to get it" lines can show it.
 */
export async function loadResistGear(items: readonly ClientItem[], gear: GearData, settings: GearSettings): Promise<PreBisPlan> {
  const ranking = rankPreRaid(items, gear, { ...settings, includePvp: false }, fireResistance, PRE_BIS_CHOICES_PER_SLOT);
  const { slots, clashes, chains, patterns, instances, world } = await loadPreBisSlots(ranking, settings);
  return { slots, clashes, chains, patterns, instances, world, enchants: [], oils: [] };
}
