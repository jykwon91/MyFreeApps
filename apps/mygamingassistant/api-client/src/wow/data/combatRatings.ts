import type { StatKey } from "./statKeys";
import type { RatingConversion } from "../types/scoring/ratingConversion";

/**
 * Forever's combat ratings, from the client's own table `gametables/combatratings.txt` (file 1391669,
 * `https://wago.tools/api/casc/1391669?download&branch=wowf&build=<build>`), the same in builds 1.60.1.71037,
 * 71139, 71309 and 71346 and at every level from 1 to 60. Tooltips agree: 14 crit rating reads "1.0%"
 * (Purified Gnarlybark Staff).
 *
 * Plain hit, crit and haste on an item count for melee, ranged and spells. Expertise and defense rating are
 * left out: which unit of those stats the table's figure buys isn't confirmed.
 */
export const RATING_CONVERSIONS: Partial<Record<StatKey, RatingConversion>> = {
  hit_rating: { perPct: 10, countsAs: ["hit_pct", "spell_hit_pct"] },
  crit_rating: { perPct: 14, countsAs: ["crit_pct", "spell_crit_pct"] },
  haste_rating: { perPct: 10, countsAs: ["haste_pct", "spell_haste_pct"] },
  spell_hit_rating: { perPct: 10, countsAs: ["spell_hit_pct"] },
  spell_crit_rating: { perPct: 14, countsAs: ["spell_crit_pct"] },
  dodge_rating: { perPct: 12, countsAs: ["dodge_pct"] },
  parry_rating: { perPct: 15, countsAs: ["parry_pct"] },
  block_rating: { perPct: 5, countsAs: ["block_pct"] },
};
