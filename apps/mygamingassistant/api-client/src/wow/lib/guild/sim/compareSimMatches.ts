import type { GuildMatch } from "../../../types/guild/guildMatch";
import type { SimVerdict } from "../../../types/guild/sim/simVerdict";

const VERDICT_ORDER: Readonly<Record<SimVerdict, number>> = { upgrade: 0, trade_off: 1, not_upgrade: 2 };

/**
 * Upgrades before trade-offs, then the bigger total gain (`score`), as the server ranks them. A simulated
 * match sorts before a quick one: their scores aren't comparable.
 */
export function compareSimMatches(a: GuildMatch, b: GuildMatch): number {
  if (!a.sim || !b.sim) return Number(!a.sim) - Number(!b.sim);
  return VERDICT_ORDER[a.sim.verdict] - VERDICT_ORDER[b.sim.verdict] || b.score - a.score;
}
