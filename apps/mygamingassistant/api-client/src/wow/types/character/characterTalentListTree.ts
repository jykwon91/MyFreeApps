import type { CharacterTalentListEntry } from "./characterTalentListEntry";

/** One tree of a saved set as a list: for screens that don't draw the talent grid. */
export interface CharacterTalentListTree {
  name: string;
  /** Icon file data id; 0 = no icon. */
  icon: number;
  points: number;
  /** The talents with points, in grid order. */
  talents: CharacterTalentListEntry[];
}
