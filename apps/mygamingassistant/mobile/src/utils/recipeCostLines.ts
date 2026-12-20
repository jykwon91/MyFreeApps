import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { craftedVerdict } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import { auctionCopper } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import { materialsCost } from "@mygamingassistant/api-client/wow/prices/materialsCost";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import type { RecipeCostLines } from "../types/RecipeCostLines";

/**
 * What one craft costs at auction prices, in words: the materials (an "at least" sum when one has no price, and which), the made
 * item bought outright, and which is cheaper. Null when no material has a price, so nothing is said that would read as free.
 */
export function recipeCostLines(entry: Pick<RecipeEntry, "reagents" | "makes">, prices: AuctionPrices): RecipeCostLines | null {
  if (entry.reagents.length === 0) return null;
  const cost = materialsCost(entry.reagents, prices);
  if (cost.missing.length === cost.materials) return null;
  const made = entry.makes?.count ?? 1;
  const buy = entry.makes ? auctionCopper(prices, entry.makes.id) : undefined;
  return {
    materials: `${cost.missing.length ? "At least " : ""}${formatCost(cost.total)}`,
    unpriced: cost.missing.length ? cost.missing.join(", ") : null,
    buy: buy === undefined ? null : formatCost(buy),
    verdict: entry.makes ? craftedVerdict(cost, buy, made) : null,
  };
}
