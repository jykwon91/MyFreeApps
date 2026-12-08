import type { QuestFilter } from "./questFilter";

/** One active quest filter from the Filters sheet, in words. */
export interface QuestFilterChip {
  key: "side" | "level" | "isNew" | "seenInGame";
  label: string;
  /** The filters that clear it. */
  clears: Partial<QuestFilter>;
}
