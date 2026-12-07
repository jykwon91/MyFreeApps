import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftedReagent } from "@mygamingassistant/api-client/wow/types/itemPages/craftedReagent";
import { PRICE_MESSAGES } from "../constants/wowPrices";

/** A material's price: each, or the total for a count above 1. Copper is undefined for an item with no auction price. */
export function reagentPrice(prices: AuctionPrices, reagent: CraftedReagent): { copper: number | undefined; suffix: string } {
  const each = auctionCopper(prices, reagent.id);
  const suffix = reagent.count > 1 ? PRICE_MESSAGES.forCount(reagent.count) : PRICE_MESSAGES.each;
  return { copper: each === undefined ? undefined : each * reagent.count, suffix };
}
