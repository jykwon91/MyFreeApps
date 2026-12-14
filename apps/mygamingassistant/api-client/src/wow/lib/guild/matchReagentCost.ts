import type { AuctionPrices } from "../../types/auctionPrices";
import type { GuildMatch } from "../../types/guild/guildMatch";

/**
 * The auction-house cost of all reagents for one craft, in copper. Null when prices aren't known or any
 * reagent has none (it can't be totalled); 0 when nothing needs buying.
 */
export function matchReagentCost(match: GuildMatch, prices: AuctionPrices | null | undefined): number | null {
  if (!prices) return null;
  let total = 0;
  for (const reagent of match.proposed.reagents) {
    const price = prices.byId.get(reagent.id);
    if (!price) return null;
    total += price.marketValue * reagent.count;
  }
  return total;
}
