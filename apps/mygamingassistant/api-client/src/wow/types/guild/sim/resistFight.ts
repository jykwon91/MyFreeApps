import type { ResistHit } from "./resistHit";
import type { SimResistSchool } from "./simResistSchool";

/** The fight a school's resistance is judged in. */
export interface ResistFight {
  school: SimResistSchool;
  boss: string;
  raid: string;
  why: string;
  hits: ResistHit[];
  notes: string[];
}
