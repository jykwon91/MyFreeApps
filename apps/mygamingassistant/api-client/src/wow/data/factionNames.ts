import { FACTION, type Faction } from "../types/worldMap";

/** "Alliance" / "Horde" / "Neutral", as the pages, the chat's tool results and cards spell a faction. */
export const FACTION_NAME: Readonly<Record<Faction, string>> = {
  [FACTION.alliance]: "Alliance",
  [FACTION.horde]: "Horde",
  [FACTION.neutral]: "Neutral",
};
