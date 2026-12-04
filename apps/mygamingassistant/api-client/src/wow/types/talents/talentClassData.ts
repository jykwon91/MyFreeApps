import type { WowClassId } from "../../data/classes";
import type { TalentTree } from "./talentTree";

/** A class's talent trees, ready for the calculator. */
export interface TalentClassData {
  classId: WowClassId;
  /** The game build of the Game Data API the trees were read from. */
  apiBuild: string;
  trees: readonly TalentTree[];
}
