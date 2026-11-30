import { hasSources, RARE_DROP_PERCENT, splitVendors } from "@/games/wow-forever/food/recipeSources";
import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";
import type { FarmPlanInput } from "@/games/wow-forever/types/farm/farmPlanInput";
import type { ItemSources } from "@/games/wow-forever/types/recipeSources";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

function isKnown(sources: ItemSources): boolean {
  return hasSources({ ...sources, drop: null }) || sources.objectSpots.length > 0;
}

/**
 * Vendors, gathering, skinning and the rest, from the recipe's profession's data
 * (else the first file that knows the item). The creature drops those files carry
 * are a short per-zone summary, so they're left out: the farm data has them.
 */
export function farmSourcesOf(itemId: number, { entry, data }: Pick<FarmPlanInput, "entry" | "data">): ItemSources {
  const files = [...data.crafting]
    .sort(([a], [b]) => Number(b === entry.profession) - Number(a === entry.profession))
    .map(([, crafting]) => crafting.sources);
  if (entry.profession === "cooking") files.unshift(data.foodSources);
  else files.push(data.foodSources);
  const known = files.map((file) => file.reagent(itemId)).find(isKnown);
  return { ...(known ?? files[0].reagent(itemId)), drop: null };
}

/** A vendor you can buy it from who never runs out. */
export function hasUnlimitedVendor(sources: ItemSources, faction: PlayerFaction): boolean {
  return splitVendors(sources.vendors, faction, null).yours.some((v) => !v.limited);
}

/** A ranked mob drops it often enough to farm. */
export function hasFarmMob(drop: FarmDrop | null): boolean {
  return drop !== null && drop.mobs.some((m) => m.chance >= RARE_DROP_PERCENT);
}

/** Some way to get it without crafting it. */
export function hasWayWithoutCrafting(sources: ItemSources, drop: FarmDrop | null, faction: PlayerFaction): boolean {
  if (hasFarmMob(drop) || sources.skinning !== null || sources.disenchant !== null) return true;
  if (splitVendors(sources.vendors, faction, null).yours.length > 0) return true;
  return sources.fishing.length + sources.containers.length + sources.objectSpots.length + sources.quests.length > 0;
}
