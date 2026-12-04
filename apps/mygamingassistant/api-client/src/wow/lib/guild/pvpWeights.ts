import { PVP_STAMINA_SHARE } from "../../data/guild/guildHelpPvp";
import type { StatWeights } from "../../data/weights/statWeights";
import { mainStatPoint } from "./mainStatPoint";

/**
 * PvP weights built from PvE ones: Stamina is raised to PVP_STAMINA_SHARE of one point of the
 * wearer's best main stat (never lowered). Everything else is unchanged. An estimate — see guildHelpPvp.
 */
export function pvpWeights(weights: StatWeights): StatWeights {
  const stamina = Math.max(weights.stats.stamina ?? 0, mainStatPoint(weights) * PVP_STAMINA_SHARE);
  return { ...weights, stats: { ...weights.stats, stamina } };
}
