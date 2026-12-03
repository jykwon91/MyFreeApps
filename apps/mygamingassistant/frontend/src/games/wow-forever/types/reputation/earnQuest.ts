import type { Faction } from "@/games/wow-forever/types/worldMap";

/** A quest that gives a faction's reputation (Classic data). */
export interface EarnQuest {
  id: number;
  title: string;
  level: number;
  side: Faction;
  /** Reputation the quest gives. */
  value: number;
}
