import type { Talent } from "../talents/talent";

/** The talent opened on the character page and the character's rank in it. */
export interface CharacterTalentPicked {
  talent: Talent;
  rank: number;
}
