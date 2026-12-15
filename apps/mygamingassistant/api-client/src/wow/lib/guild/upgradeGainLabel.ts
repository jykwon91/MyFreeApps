import { STAT_LABELS } from "../../data/statKeys";
import type { UpgradeGain } from "../../types/guild/upgradeGain";
import { isSmallGain } from "./isSmallGain";

/** "Worth +4 Intellect": a gain in the wearer's best main stat; "Small: worth +0.7 …" under one point. */
export function upgradeGainLabel(gain: UpgradeGain): string {
  const worth = `+${gain.points} ${STAT_LABELS[gain.stat]}`;
  return isSmallGain(gain) ? `Small: worth ${worth}` : `Worth ${worth}`;
}
