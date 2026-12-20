import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { craftedVerdict, materialsSumText, NO_AUCTION_PRICE_TEXT, notCountedText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { RecipeCostLines } from "../types/RecipeCostLines";

/**
 * What one craft costs at auction prices, in the website's words: the materials ("at least" when one has no price, "no auction
 * price" when none has, never 0), what is left out, the made item bought outright (or "no auction price"), and which is cheaper.
 */
export function recipeCostLines(entry: Pick<RecipeEntry, "reagents" | "makes">, prices: AuctionPrices): RecipeCostLines {
  const cost = materialsCost(entry.reagents, prices);
  const buy = entry.makes ? auctionCopper(prices, entry.makes.id) : undefined;
  return {
    materials: entry.reagents.length === 0 ? null : (materialsSumText(cost) ?? NO_AUCTION_PRICE_TEXT),
    notCounted: notCountedText(cost),
    buy: entry.makes ? (buy === undefined ? NO_AUCTION_PRICE_TEXT : formatCost(buy)) : null,
    verdict: entry.makes && entry.reagents.length > 0 ? craftedVerdict(cost, buy, entry.makes.count) : null,
  };
}
