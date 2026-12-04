import type { WowClassId } from "../../data/classes";
import type { BisListPhase } from "../../data/bisLists/bisListPhases";
import type { BisListItems } from "./bisListItems";

/** What a share link carries: the list without anything personal to this browser. */
export interface SharedBisList {
  name: string;
  classId: WowClassId;
  /** Always a real spec of the class. */
  specId: string;
  phase: BisListPhase;
  items: BisListItems;
}
