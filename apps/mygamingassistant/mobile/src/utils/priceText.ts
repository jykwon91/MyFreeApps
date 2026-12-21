import type { MaterialsCost } from "@mygamingassistant/api-client/wow/types/materialsCost";
import { PRICE_MESSAGES } from "../constants/wowPrices";
import type { PriceText } from "../types/PriceText";
import { priceParts } from "./priceParts";

/** One auction price, or "No auction price" for an item with none (never 0, which would read as free). */
export function auctionPriceText(copper: number | undefined): PriceText {
  return priceParts(copper);
}

/** What a set of materials comes to: the sum ("at least" when some have no price), or that none has one. */
export function materialsPriceText(materials: MaterialsCost): PriceText {
  if (materials.missing.length === materials.materials) return priceParts(undefined);
  const { text, spoken } = priceParts(materials.total);
  return materials.missing.length > 0 ? { text: `${PRICE_MESSAGES.atLeast} ${text}`, spoken: `${PRICE_MESSAGES.atLeast} ${spoken}` } : { text, spoken };
}
