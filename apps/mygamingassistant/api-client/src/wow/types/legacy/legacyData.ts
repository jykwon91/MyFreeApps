import type { LegacyCategory } from "./legacyCategory";
import type { LegacyReward } from "./legacyReward";
import type { LegacyTree } from "./legacyTree";

/** The Legacy planner's data, decoded from `data/legacy/legacy.json`. */
export interface LegacyData {
  /** Most points one character can spend (the game files' cap). */
  cap: number;
  pointIcon: number;
  trees: readonly LegacyTree[];
  categories: readonly LegacyCategory[];
  /** Every challenge id, for the checklist. */
  challengeIds: readonly string[];
  rankMax: number;
  rewards: readonly LegacyReward[];
}
