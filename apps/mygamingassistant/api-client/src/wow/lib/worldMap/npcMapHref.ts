import { WORLD_MAP_PAGE_PATH } from "../../data/worldMap/mapMarks";
import { MAP_PARAM, NPC_PARAM } from "../../data/worldMap/mapUrlParams";

/**
 * `/wow-forever/map?npc=<id>`: the World Map opened on this NPC, picked. `zoneId`: the zone a line names it in
 * (`?m=<zone>&npc=<id>`), for an NPC standing in more than one, so the map opens the spawn the line means.
 */
export function npcMapHref(npcId: number, zoneId?: number): string {
  const zone = zoneId === undefined ? "" : `${MAP_PARAM}=${zoneId}&`;
  return `${WORLD_MAP_PAGE_PATH}?${zone}${NPC_PARAM}=${npcId}`;
}
