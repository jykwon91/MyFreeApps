import { WORLD_MAP_COPY } from "../../data/worldMap/worldMapCopy";
import type { PoiSides } from "../../types/mapLayers/poiSides";
import { FACTION, POI_KIND, type MapPoi, type PlayerFaction } from "../../types/worldMap";

/** Who can use a place, for its badges: "Neutral town" (a service) or "Both factions" (a quest giver), or the other faction's. */
export function poiSideBadge(poi: MapPoi, faction: PlayerFaction): PoiSides {
  let side: string | null = null;
  if (poi.faction === FACTION.neutral && poi.kind === POI_KIND.service) side = WORLD_MAP_COPY.neutralTown;
  else if (poi.faction === FACTION.neutral && poi.kind === POI_KIND.questGiver) side = WORLD_MAP_COPY.bothFactions;
  return { side, isOtherFaction: poi.faction !== FACTION.neutral && poi.faction !== faction };
}
