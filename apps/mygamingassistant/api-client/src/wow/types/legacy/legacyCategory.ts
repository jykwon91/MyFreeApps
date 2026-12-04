import type { LegacyChallengeGroup } from "./legacyChallengeGroup";

/** A top-level achievement category of Legacy challenges. */
export interface LegacyCategory {
  name: string;
  groups: readonly LegacyChallengeGroup[];
}
