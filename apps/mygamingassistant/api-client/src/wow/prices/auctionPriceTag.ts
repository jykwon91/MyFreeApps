import { priceTagSuffix } from "../data/prices/priceCopy";
import type { AuctionPrices } from "../types/auctionPrices";
import { auctionCopper } from "./auctionPrices";

export interface AuctionPriceTag {
  /** What `count` of the item cost together, or undefined for an item with no auction price (never 0, which would read as free). */
  copper: number | undefined;
  /** "each" or "for 4". */
  suffix: string;
}

/** A material's price as a recipe line shows it: each, or the total for a count above 1. Both apps word it the same. */
export function auctionPriceTag(prices: AuctionPrices, itemId: number, count: number): AuctionPriceTag {
  const each = auctionCopper(prices, itemId);
  return { copper: each === undefined ? undefined : each * count, suffix: priceTagSuffix(count) };
}
