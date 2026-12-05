/** The line under a spell's name about when it can first be had. */
export interface SpellFirstLevelLine {
  lead: string;
  /** "11 ranks"; null for a spell with one. */
  ranks: string | null;
  /** The level is Classic's. */
  isClassic: boolean;
}
