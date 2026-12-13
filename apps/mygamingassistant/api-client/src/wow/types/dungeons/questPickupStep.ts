import type { QuestGiver } from "./questGiver";
import type { Faction } from "../worldMap";

/** A quest before a dungeon quest in its line, with who gives it and where (Classic data). */
export interface QuestPickupStep {
  id: number;
  title: string;
  level: number;
  minLevel: number;
  side: Faction;
  /** Everyone who starts it; the player's side picks one. */
  givers: readonly QuestGiver[];
}
