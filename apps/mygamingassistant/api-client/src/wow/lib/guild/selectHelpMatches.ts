import type { GuildHelpPick } from "../../types/guild/guildHelpPick";
import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/** Enchant scores are sums of fractions, so equal worth can differ in the last bits. */
const SAME_SCORE_TOLERANCE = 1e-9;

function pickOf({ options: [best, second] }: GuildSlotOptions): GuildHelpPick {
  const sameGain = second !== undefined && Math.abs(best.score - second.score) < SAME_SCORE_TOLERANCE;
  return { best, second: second ?? null, sameGain };
}

/** The top two options per slot. `order` sorts the picks by their best; without it, slot order is kept. */
export function selectHelpMatches(
  slots: readonly GuildSlotOptions[],
  order?: (a: GuildMatch, b: GuildMatch) => number,
): GuildHelpPick[] {
  const picks = slots.map(pickOf);
  if (order) picks.sort((a, b) => order(a.best, b.best));
  return picks;
}
