import { gainPoints } from "./gainPoints";
import { bestMainStat, mainStatPoint } from "./mainStatPoint";
import type { StatWeights } from "../../data/weights/statWeights";
import type { UpgradeGain } from "../../types/guild/upgradeGain";

/** An enchant's worth told in points of the wearer's best main stat; null when no main stat counts. */
export function enchantUpgrade(value: number, weights: StatWeights): UpgradeGain | null {
  const stat = bestMainStat(weights);
  const point = mainStatPoint(weights);
  return stat && point > 0 ? { points: gainPoints(value / point), stat } : null;
}
