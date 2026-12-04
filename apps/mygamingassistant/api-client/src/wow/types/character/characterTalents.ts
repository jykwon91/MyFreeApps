import type { CharacterTalentGroup } from "./characterTalentGroup";

/** A character's talents: each saved set, the active one first; no groups = no points spent yet. */
export interface CharacterTalents {
  groups: CharacterTalentGroup[];
}
