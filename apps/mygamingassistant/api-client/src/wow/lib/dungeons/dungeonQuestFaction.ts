import type { PlayerFaction } from "../../types/worldMap";
import { FACTION_PARAM, parseFactionParam } from "../factionParam";

/** The faction a dungeon page shows quests for: `?faction=` for this visit, else the saved one. Changing the view never changes the saved faction. */
export function dungeonQuestFaction(params: URLSearchParams, saved: PlayerFaction): PlayerFaction {
  return parseFactionParam(params.get(FACTION_PARAM)) ?? saved;
}
