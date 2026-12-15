import { SAME_SCORE_TOLERANCE } from "../../data/guild/guildHelpConfig";
import type { GuildMatch } from "../../types/guild/guildMatch";

/** On equal worth: your own craft, a guild mate's, a confirmed source, an unconfirmed one, then a kit nobody makes. */
function sourceRank(match: GuildMatch): number {
  if (match.crafter) return match.crafter.slug === match.beneficiary.slug ? 0 : 1;
  if (match.applier?.craft) return 4;
  return match.applier?.confirmed ? 2 : 3;
}

/**
 * Orders two enchant options for the same slot, best first: worth first, then how easy it is to get
 * (`sourceRank`), then skill, then a stable order.
 */
export function compareEnchantOptions(a: GuildMatch, b: GuildMatch): number {
  if (Math.abs(a.score - b.score) >= SAME_SCORE_TOLERANCE) return b.score - a.score;
  const rank = sourceRank(a) - sourceRank(b);
  if (rank !== 0) return rank;
  if (a.crafter && b.crafter) {
    if (a.crafter.skill !== b.crafter.skill) return b.crafter.skill - a.crafter.skill;
    if (a.crafter.slug !== b.crafter.slug) return a.crafter.slug < b.crafter.slug ? -1 : 1;
  }
  return b.proposed.spell - a.proposed.spell;
}
