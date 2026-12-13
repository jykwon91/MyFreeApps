import type { StatKey } from "../../data/statKeys";

export interface RatingConversion {
  /** Rating for 1% of the stat. */
  perPct: number;
  /** The percent stats it gives; it's worth the best of their weights. */
  countsAs: readonly StatKey[];
}
