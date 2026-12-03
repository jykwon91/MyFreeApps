import type { Faction } from "@/games/wow-forever/types/worldMap";

/** A quest whose reward is the item (Classic data). */
export interface ReputationRewardQuest {
  id: number;
  title: string;
  level: number;
  side: Faction;
}
