import { FARM_METHOD } from "../../types/farm/farmMethod";
import type { FarmMaterial } from "../../types/farm/farmMaterial";
import type { FarmSectionLayout } from "../../types/farm/farmSectionLayout";
import type { PlayerFaction } from "../../types/worldMap";
import { hasWayWithoutCrafting } from "./farmSources";
import { farmMethod } from "./farmVerdict";

export function farmSectionLayout(material: FarmMaterial, faction: PlayerFaction): FarmSectionLayout {
  const { sources, drop } = material;
  const method = farmMethod(material, faction);
  const hasRanked = Boolean(drop?.mobs.length);
  const hasOtherSources = hasWayWithoutCrafting(sources, null, faction) || sources.vendors.length > 0;
  const mobsAside = method === FARM_METHOD.buy || method === FARM_METHOD.make;
  return { method, hasRanked, hasOtherSources, mobsFirst: method === FARM_METHOD.drops, mobsAside, othersOpen: !hasRanked && !mobsAside && !hasOtherSources };
}
