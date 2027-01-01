import { WORLD_MAP_PAGE_PATH } from "../../data/worldMap/mapMarks";
import { DIR_PARAM, MAP_PARAM, NPC_PARAM, TO_PARAM } from "../../data/worldMap/mapUrlParams";

/**
 * `/wow-forever/map?npc=<id>`: the World Map opened on this NPC, picked. `zoneId`: the zone a line names it in
 * (`?m=<zone>&npc=<id>`), for an NPC standing in more than one, so the map opens the spawn the line means.
 */
export function npcMapHref(npcId: number, zoneId?: number): string {
  const zone = zoneId === undefined ? "" : `${MAP_PARAM}=${zoneId}&`;
  return `${WORLD_MAP_PAGE_PATH}?${zone}${NPC_PARAM}=${npcId}`;
}

/** `/wow-forever/map?to=npc:<id>&dir=1`: the World Map with the way to this NPC from where you are, open. */
export function npcDirectionsHref(npcId: number): string {
  return `${WORLD_MAP_PAGE_PATH}?${TO_PARAM}=npc:${npcId}&${DIR_PARAM}=1`;
}
