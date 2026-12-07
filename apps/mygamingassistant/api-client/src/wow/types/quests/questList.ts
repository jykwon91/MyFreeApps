import type { QuestIndex } from "./questIndex";

/** What the quest list needs: every quest, and which of them the Forever client has seen. */
export interface QuestList {
  index: QuestIndex;
  seenIds: ReadonlySet<number>;
}
