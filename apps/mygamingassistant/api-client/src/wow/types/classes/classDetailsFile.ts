import type { WowClassId } from "../../data/classes";
import type { ClassDetail } from "./classDetail";

/** Shape of ``data/classes/classDetails.json`` as the generator writes it. */
export interface ClassDetailsFile {
  source: string;
  clientBuild: string;
  classes: Record<WowClassId, ClassDetail>;
}
