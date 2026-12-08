import type { TalentBuild } from "./talentBuild";
import type { TalentOrderEntry } from "./talentOrderEntry";

/** What a calculator query names: the build, its level and spend order, and whether a `?b=` was refused. */
export interface TalentBuildRead {
  build: TalentBuild;
  level: number;
  /** A `?b=` was given but this class can't have it; the build is empty. */
  broken: boolean;
  /** The spend order, or null when the query has none or it doesn't replay to the build. */
  order: readonly TalentOrderEntry[] | null;
}
