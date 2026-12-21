import { materialsSumText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { spokenCost } from "@mygamingassistant/api-client/wow/prices/spokenPrice";
import type { MaterialsCost } from "@mygamingassistant/api-client/wow/types/materialsCost";
import type { PriceText } from "../types/PriceText";
import { PRICE_MESSAGES } from "../constants/wowPrices";
import { priceParts } from "./priceParts";

/** One auction price, or null for an item with none (never 0, which would read as free). */
export function auctionPriceText(copper: number | undefined): PriceText | null {
  return copper === undefined ? null : priceParts(copper);
}

/** The materials' sum ("at least ~1s 20c" with a material unpriced), or null when none has a price. */
export function materialsPriceText(cost: MaterialsCost): PriceText | null {
  const text = materialsSumText(cost);
  if (text === null) return null;
  return { text, spoken: `${cost.missing.length ? `${PRICE_MESSAGES.atLeast} ` : ""}${spokenCost(cost.total)}` };
}
