import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";

/** A Quests filter that is on, with the filters that turn it off. */
export interface QuestFilterBarChip {
  clears: Partial<QuestFilter>;
}
