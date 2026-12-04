import { SERVICE_KIND } from "../../data/worldMap/serviceKinds";
import { canBuyFrom } from "../../food/recipeSources";
import { poiOption } from "./stopOptions";
import type { StopOption } from "../../types/goalPlanner/stopOption";
import type { PlayerFaction, WorldMapData } from "../../types/worldMap";

/** Every auctioneer on the World Map who'll serve your faction (your capitals' and the goblin towns'). */
export function auctioneerOptions(data: WorldMapData, faction: PlayerFaction): StopOption[] {
  return data.pois
    .filter((p) => p.subkind === SERVICE_KIND.auctioneer && canBuyFrom(p.faction, faction))
    .map((p) => poiOption(p, data.zoneById.get(p.zone)?.name ?? ""));
}
