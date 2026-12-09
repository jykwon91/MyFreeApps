import type { ItemQuestStart } from "./itemQuestStart";
import type { QuestSource } from "../recipeSources";

/** A quest that rewards the item. */
export interface ItemQuest extends QuestSource {
  /** Level to pick it up. */
  minLevel: number;
  /** "druid" when only one class gets it; "" for every class. */
  classes: string;
  /** Whether the quest has a page of its own (the Classic-only ones, like the Naxxramas tier quests, have none). */
  hasPage: boolean;
  /** How it starts when no giver of it is on the World Map; null when a giver is. */
  start: ItemQuestStart | null;
}
