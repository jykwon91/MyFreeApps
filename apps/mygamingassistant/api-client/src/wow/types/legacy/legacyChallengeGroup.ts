import type { LegacyChallenge } from "./legacyChallenge";

/** A sub-category's challenges (name null when the category has no sub-categories). */
export interface LegacyChallengeGroup {
  name: string | null;
  challenges: readonly LegacyChallenge[];
}
