import type { GuildHelpPick } from "../../types/guild/guildHelpPick";
import type { GuildHelpSelection } from "../../types/guild/guildHelpSelection";
import type { GuildMatch } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";

/**
 * Picks one option per slot. With no limit that is the best option; with a limit, the best one whose
 * reagent cost is within it (so the second or third best shows when the best costs too much). Options with
 * no known price can't be checked against a limit, so they're passed over and counted.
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
    return { picks, hiddenUnknownPrice: 0 };
  }

  const picks: GuildHelpPick[] = [];
  let hiddenUnknownPrice = 0;
  for (const slot of slots) {
    const costs = slot.options.map(costOf);
    const chosen = costs.findIndex((cost) => cost !== null && cost <= capCopper);
    const passedOver = chosen === -1 ? costs : costs.slice(0, chosen);
    hiddenUnknownPrice += passedOver.filter((cost) => cost === null).length;
    if (chosen === -1) continue;
    picks.push({ match: slot.options[chosen], skippedBest: chosen === 0 ? null : { cost: costs[0] } });
  }
  if (order) picks.sort((a, b) => order(a.match, b.match));
  return { picks, hiddenUnknownPrice };
}
