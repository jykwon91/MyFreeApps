import { RESISTANCE_STATS } from "../data/statKeys";
import type { StatWeights } from "../data/weights/statWeights";

/** The same scale with resistance unscored, for every score that isn't PvP. Pure. */
export function withoutResistance(weights: StatWeights): StatWeights {
  const stats = { ...weights.stats };
  for (const stat of RESISTANCE_STATS) delete stats[stat];
  return { ...weights, stats };
}
