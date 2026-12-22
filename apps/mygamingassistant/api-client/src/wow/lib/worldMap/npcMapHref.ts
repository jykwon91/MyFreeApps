import { WORLD_MAP_PAGE_PATH } from "../../data/worldMap/mapMarks";
import { NPC_PARAM } from "../../data/worldMap/mapUrlParams";

/** `/wow-forever/map?npc=<id>`: the World Map opened on this NPC, picked. */
export function npcMapHref(npcId: number): string {
  return `${WORLD_MAP_PAGE_PATH}?${NPC_PARAM}=${npcId}`;
}
