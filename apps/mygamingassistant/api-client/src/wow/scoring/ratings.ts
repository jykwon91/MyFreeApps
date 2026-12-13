import { RATING_CONVERSIONS } from "../data/combatRatings";
import type { StatKey } from "../data/statKeys";
import type { StatWeights } from "../data/weights/statWeights";

/**
 * What one point of a stat is worth: its own weight, else for a rating the best weight among the percent
 * stats it gives, per point of rating. Undefined = the scale doesn't value it.
 */
export function statWeight(key: StatKey, weights: StatWeights): number | undefined {
  const own = weights.stats[key];
  const rating = RATING_CONVERSIONS[key];
  if (own !== undefined || !rating) return own;
  const best = Math.max(...rating.countsAs.map((pct) => weights.stats[pct] ?? 0));
  return best > 0 ? best / rating.perPct : undefined;
}

/** How much of `key` makes 1% of the percent stat `pct`; null when it gives none of it. */
export function amountPerPct(key: StatKey, pct: StatKey): number | null {
  if (key === pct) return 1;
  const rating = RATING_CONVERSIONS[key];
  return rating?.countsAs.includes(pct) ? rating.perPct : null;
}
