/** What one craft makes at today's market prices after the cut; a reason when it can't be said. Pure. */
import { MIN_PRODUCT_LISTINGS } from "../../data/auctionHouse/reagentDemandRules";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { CraftProfit } from "../../types/advisor/craftProfit";
import type { CraftReagent } from "../../types/crafting";

export function craftProfit(
  { prices, cut }: Pick<AdvisorInput, "prices" | "cut">,
  creates: { id: number; name: string; count: number },
  reagents: readonly CraftReagent[],
): CraftProfit | string {
  if (!prices) return "auction prices didn't load";
  const product = prices.byId.get(creates.id);
  if (!product) return `nobody is selling ${creates.name}`;
  if (product.listings < MIN_PRODUCT_LISTINGS) return `too few ${creates.name} on sale to trust the price`;
  let cost = 0;
  for (const reagent of reagents) {
    const price = prices.byId.get(reagent.id);
    if (!price) return `no auction price for ${reagent.name}`;
    cost += price.marketValue * reagent.count;
  }
  const sale = Math.floor(product.marketValue * creates.count * (1 - cut));
  return { sale, cost, profit: sale - cost };
}
