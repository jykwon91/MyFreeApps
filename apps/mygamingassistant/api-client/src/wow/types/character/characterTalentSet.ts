import type { CharacterTalentTreeSummary } from "./characterTalentTreeSummary";
import type { TalentBuild } from "../talents/talentBuild";

/** One saved set read against the class's trees. */
export interface CharacterTalentSet {
  build: TalentBuild;
  /** Trees in the class's own order (the "28 / 0 / 0" order). */
  trees: CharacterTalentTreeSummary[];
  /** Picks whose id isn't in MGA's tree file. */
  unknown: number;
}
