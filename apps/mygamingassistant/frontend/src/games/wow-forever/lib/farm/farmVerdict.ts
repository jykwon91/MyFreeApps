import { matSummary, unknownMat, type MatPlace } from "@/games/wow-forever/crafting/matSources";
import { FARM_TEXT } from "@/games/wow-forever/data/farm/farmConfig";
import { canFarm, describeGather, gatherOfSpots, levelRange, questsFor, splitVendors } from "@/games/wow-forever/food/recipeSources";
import { hasFarmMob, hasUnlimitedVendor, hasWayWithoutCrafting } from "@/games/wow-forever/lib/farm/farmSources";
import type { FarmMaterial } from "@/games/wow-forever/types/farm/farmMaterial";
import type { FarmMob } from "@/games/wow-forever/types/farm/farmMob";
import { FARM_METHOD, type FarmMethod } from "@/games/wow-forever/types/farm/farmMethod";

/** The main way to get a material: bought, made, gathered, skinned or farmed off mobs. */
export function farmMethod(material: FarmMaterial, faction: MatPlace["faction"]): FarmMethod {
  const { sources, drop, craft } = material;
  if (hasUnlimitedVendor(sources, faction)) return FARM_METHOD.buy;
  if (material.expanded) return FARM_METHOD.make;
  if (gatherOfSpots(sources.objectSpots)) return FARM_METHOD.gather;
  if (sources.skinning) return FARM_METHOD.skin;
  if (hasFarmMob(drop)) return FARM_METHOD.drops;
  if (hasWayWithoutCrafting(sources, drop, faction) || drop || craft) return FARM_METHOD.other;
  return FARM_METHOD.unknown;
}

/** A way better than a rare drop or a chest: a vendor, disenchanting, a quest, fishing or something on the ground. */
function hasNamedWay({ sources }: FarmMaterial, faction: MatPlace["faction"]): boolean {
  if (sources.disenchant !== null || splitVendors(sources.vendors, faction, null).yours.length > 0) return true;
  return questsFor(sources.quests, faction).length + sources.fishing.length + sources.objectSpots.length > 0;
}

/** The best mob to name: with "only mobs I can farm" on, the first one that isn't too high. */
function bestMob({ drop }: FarmMaterial, level: number | null, fitsOnly: boolean): FarmMob | undefined {
  if (!fitsOnly || level === null) return drop?.mobs[0];
  return drop?.mobs.find((m) => canFarm(m, level));
}

/** The one line under a material's name that answers "how do I get this?". */
export function farmVerdict(material: FarmMaterial, place: MatPlace, fitsOnly = false): string {
  const { sources, drop, craft } = material;
  const easiest = () => matSummary({ sources, madeBy: null }, place, 1);
  const method = farmMethod(material, place.faction);
  if (method === FARM_METHOD.buy) return `Buy it, no farming needed. ${easiest()}.`;
  if (method === FARM_METHOD.make) return craft?.own ? "You make it yourself: farm what goes into it." : "It's crafted: farm what goes into it.";
  if (method === FARM_METHOD.unknown) return unknownMat(material.id);
  const gather = gatherOfSpots(sources.objectSpots);
  if (method === FARM_METHOD.gather && gather) return `Gather it: ${describeGather(gather)}.`;
  if (method === FARM_METHOD.skin && sources.skinning) return `Skin beasts ${levelRange(sources.skinning.levels)}.`;
  if (method === FARM_METHOD.drops) {
    const best = bestMob(material, place.level, fitsOnly);
    if (!best) return `None of the mobs that drop it can be farmed at level ${place.level} yet.`;
    const where = best.spot ? ` in ${best.spot.zoneName}` : "";
    const unchecked = drop?.outlier && best === drop.mobs[0] ? " (not checked in game)" : "";
    return `Best drop chance: ${best.name}, ${best.chance}%${where}${unchecked}.`;
  }
  if (hasNamedWay(material, place.faction)) return `${easiest()}.`;
  if (craft) return `Crafted${craft.profession ? ` with ${craft.profession}` : ""}.`;
  const rarest = drop?.mobs[0];
  if (rarest) return `No mob is worth farming for it: the best drops it ${rarest.chance}% of the time.`;
  if (sources.containers.length) return `${easiest()}. That's the only source in the data, so there may be easier ones.`;
  return FARM_TEXT.noFarm;
}
