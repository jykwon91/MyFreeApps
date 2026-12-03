import type { WowClassId } from "@/games/wow-forever/data/classes";
import type { PlaystyleId } from "@/games/wow-forever/types/builds/playstyleId";

/** A suggested talent build, as talent names in the order the points are spent. */
export interface TalentBuildPreset {
  classId: WowClassId;
  playstyleId: PlaystyleId;
  title: string;
  note: string;
  /** [talent name, points spent there in one run] */
  steps: readonly (readonly [string, number])[];
}
