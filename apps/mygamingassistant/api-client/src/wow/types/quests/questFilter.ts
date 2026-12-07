import type { Faction } from "../worldMap";

/** Active filters on the quest list page (all optional). */
export interface QuestFilter {
  q: string;
  zoneId: number | null;
  /** null = show all */
  side: Faction | null;
  minLevel: number | null;
  maxLevel: number | null;
  isNew: boolean;
  seenInGame: boolean;
}
