import { roundedCost } from "../../crafting/matPrices";
import type { GuildHelpPick } from "../../types/guild/guildHelpPick";
import type { GuildHelpSelection } from "../../types/guild/guildHelpSelection";
import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/**
 * Picks one option per slot. With no limit that is the best option; with a limit, the best one whose
 * reagent cost is within it (so the second or third best shows when the best costs too much). The cost is
 * compared at the precision the card shows, so a "~50g" option fits a 50g limit. Options with no known price
 * can't be checked against a limit, so they're passed over and counted. Options are priced only until one fits.
 * `order` re-sorts the picks (the pick changes which gain leads); without it, slot order is kept.
 */
export function selectHelpMatches(
  slots: readonly GuildSlotOptions[],
  costOf: (match: GuildMatch) => number | null,
  capCopper: number | null,
  order?: (a: GuildMatch, b: GuildMatch) => number,
): GuildHelpSelection {
  if (capCopper === null) {
    const picks = slots.map((slot): GuildHelpPick => ({ match: slot.options[0], skippedBest: null }));
    return { picks, slotCount: slots.length, hiddenUnknownPrice: 0 };
  }

  const picks: GuildHelpPick[] = [];
  let hiddenUnknownPrice = 0;
  for (const slot of slots) {
    let bestCost: number | null = null;
    let unknown = 0;
    let chosen = -1;
    for (let i = 0; i < slot.options.length; i += 1) {
      const cost = costOf(slot.options[i]);
      if (i === 0) bestCost = cost;
      if (cost === null) unknown += 1;
      else if (roundedCost(cost) <= capCopper) {
        chosen = i;
        break;
      }
    }
    hiddenUnknownPrice += unknown;
    if (chosen === -1) continue;
    picks.push({ match: slot.options[chosen], skippedBest: chosen === 0 ? null : { cost: bestCost } });
  }
  if (order) picks.sort((a, b) => order(a.match, b.match));
  return { picks, slotCount: slots.length, hiddenUnknownPrice };
}
