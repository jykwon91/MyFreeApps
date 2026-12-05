import type { Talent } from "../talents/talent";

/** A talent the character put points in. */
export interface CharacterTalentListEntry {
  talent: Talent;
  rank: number;
  maxRank: number;
}
