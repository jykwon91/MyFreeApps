import { roundedCost } from "../../crafting/matPrices";
import type { GuildHelpPick } from "../../types/guild/guildHelpPick";
import type { GuildHelpSelection } from "../../types/guild/guildHelpSelection";
import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/** Enchant scores are sums of fractions, so equal worth can differ in the last bits. */
const SAME_SCORE_TOLERANCE = 1e-9;

function pickOf(best: GuildMatch, second: GuildMatch | null, skippedBest: GuildHelpPick["skippedBest"]): GuildHelpPick {
  const sameGain = second !== null && Math.abs(best.score - second.score) < SAME_SCORE_TOLERANCE;
  return { best, second, sameGain, skippedBest };
}

/**
 * Picks the top two options per slot. With a cost limit, the top two whose reagent cost is within it (so
 * lower ranked ones show when the top ones cost too much). The cost is compared at the precision the card
 * shows, so a "~50g" option fits a 50g limit. Options with no known price can't be checked against a limit,
 * so they're passed over and counted. Options are priced only until two fit.
 * `order` re-sorts the picks by their best (which the limit can change); without it, slot order is kept.
 */
export function selectHelpMatches(
  slots: readonly GuildSlotOptions[],
  costOf: (match: GuildMatch) => number | null,
  capCopper: number | null,
  order?: (a: GuildMatch, b: GuildMatch) => number,
): GuildHelpSelection {
  if (capCopper === null) {
    const picks = slots.map(({ options: [best, second] }) => pickOf(best, second ?? null, null));
    return { picks, slotCount: slots.length, hiddenUnknownPrice: 0 };
  }

  const picks: GuildHelpPick[] = [];
  let hiddenUnknownPrice = 0;
  for (const { options } of slots) {
    let topCost: number | null = null;
    const fitting: GuildMatch[] = [];
    for (let i = 0; i < options.length && fitting.length < 2; i += 1) {
      const cost = costOf(options[i]);
      if (i === 0) topCost = cost;
      if (cost === null) hiddenUnknownPrice += 1;
      else if (roundedCost(cost) <= capCopper) fitting.push(options[i]);
    }
    const [best, second] = fitting;
    if (!best) continue;
    picks.push(pickOf(best, second ?? null, best === options[0] ? null : { cost: topCost }));
  }
  if (order) picks.sort((a, b) => order(a.best, b.best));
  return { picks, slotCount: slots.length, hiddenUnknownPrice };
}
