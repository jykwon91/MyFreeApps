import type { Faction } from "../worldMap";

/** A quest whose reward is the item (Classic data). */
export interface ReputationRewardQuest {
  id: number;
  title: string;
  level: number;
  side: Faction;
}
