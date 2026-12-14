import type { RankedGearItem } from "./rankedGearItem";

/** The first clearly better item at a higher level than the character's. */
export interface NextGearUpgrade extends Omit<RankedGearItem, "pctOfBest"> {
  /** Score as a percentage of the best you can wear now; null when the card has nothing now. */
  pctOfBest: number | null;
}
