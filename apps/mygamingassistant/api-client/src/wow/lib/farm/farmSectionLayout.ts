import { FARM_METHOD, type FarmMethod } from "../../types/farm/farmMethod";
import type { FarmMaterial } from "../../types/farm/farmMaterial";
import type { PlayerFaction } from "../../types/worldMap";
import { hasWayWithoutCrafting } from "./farmSources";
import { farmMethod } from "./farmVerdict";

/** What one material's section shows, and in what order. */
export interface FarmSectionLayout {
  method: FarmMethod;
  /** There are ranked mobs to list. */
  hasRanked: boolean;
  /** Vendors, disenchanting, skinning, a quest, fishing or gathering to list. */
  hasOtherSources: boolean;
  /** The mobs come before the other ways: they are the main one. */
  mobsFirst: boolean;
  /** The mobs are only the second choice (bought or crafted), so they fold away. */
  mobsAside: boolean;
  /** The "not in the ranking" list starts open: there is no ranked mob and nothing easier. */
  othersOpen: boolean;
}

export function farmSectionLayout(material: FarmMaterial, faction: PlayerFaction): FarmSectionLayout {
  const { sources, drop } = material;
  const method = farmMethod(material, faction);
  const hasRanked = Boolean(drop?.mobs.length);
  const hasOtherSources = hasWayWithoutCrafting(sources, null, faction) || sources.vendors.length > 0;
  const mobsAside = method === FARM_METHOD.buy || method === FARM_METHOD.make;
  return { method, hasRanked, hasOtherSources, mobsFirst: method === FARM_METHOD.drops, mobsAside, othersOpen: !hasRanked && !mobsAside && !hasOtherSources };
}
