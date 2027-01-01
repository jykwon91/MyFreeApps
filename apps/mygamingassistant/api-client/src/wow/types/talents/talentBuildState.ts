import type { TalentBuild } from "./talentBuild";
import type { TalentBuildSnapshot } from "./talentBuildSnapshot";
import type { TalentChangeResult } from "./talentChangeResult";
import type { TalentOrderEntry } from "./talentOrderEntry";

/** The calculator's build, level and spend order — all kept in the URL. */
export interface TalentBuildState {
  build: TalentBuild;
  level: number;
  /** The lowest level the build's points allow (the level stepper's floor). */
  minLevel: number;
  /** The page was opened with a `?b=` this class can't have; the build started empty. */
  brokenLink: boolean;
  /**
   * The order points were spent — present when the user added points in this
   * session or the URL carries a valid `?o=`. null when order info is absent
   * (old links without `?o=` show the build only).
   */
  order: readonly TalentOrderEntry[] | null;
  /** Says what the point did, or why it was refused (a refused change writes nothing). */
  add: (tree: number, talent: number) => TalentChangeResult;
  remove: (tree: number, talent: number) => TalentChangeResult;
  setLevel: (level: number) => void;
  reset: () => void;
  /**
   * Writes a build, level and order taken before a Reset (its Undo), only while the calculator is still in the state Reset left;
   * says whether it did. Points spent or a level changed since are kept.
   */
  restore: (snapshot: TalentBuildSnapshot) => boolean;
}
