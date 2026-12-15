import type { ResistFight } from "./resistFight";
import type { ResistLeftOut } from "./resistLeftOut";

/** `data/guild/resistFights.json`: the fights, what every number assumes, and the schools left out. */
export interface ResistFights {
  about: string;
  clientBuild: string;
  assumptions: string[];
  schools: ResistFight[];
  leftOut: ResistLeftOut[];
  /** What's known about which raids are open on Forever. */
  forever: string;
}
