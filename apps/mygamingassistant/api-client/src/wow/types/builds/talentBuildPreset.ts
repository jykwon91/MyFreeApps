import type { WowClassId } from "../../data/classes";
import type { PlaystyleId } from "./playstyleId";

/** A suggested talent build, as talent names in the order the points are spent. */
export interface TalentBuildPreset {
  classId: WowClassId;
  playstyleId: PlaystyleId;
  title: string;
  note: string;
  /** [talent name, points spent there in one run] */
  steps: readonly (readonly [string, number])[];
}
