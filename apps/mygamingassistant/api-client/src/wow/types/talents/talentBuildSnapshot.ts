import type { TalentBuild } from "./talentBuild";
import type { TalentOrderEntry } from "./talentOrderEntry";

/** A build with its level and spend order: what a change reads and writes, and what Reset's Undo puts back. */
export interface TalentBuildSnapshot {
  build: TalentBuild;
  level: number;
  order: readonly TalentOrderEntry[] | null;
}
