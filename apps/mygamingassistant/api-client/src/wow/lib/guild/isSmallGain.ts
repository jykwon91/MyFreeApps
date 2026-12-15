import { SMALL_GAIN_POINTS } from "../../data/guild/guildHelpConfig";
import type { UpgradeGain } from "../../types/guild/upgradeGain";

/** Under one point of the wearer's best main stat: still offered, but shown as small. */
export function isSmallGain(gain: UpgradeGain): boolean {
  return gain.points < SMALL_GAIN_POINTS;
}
