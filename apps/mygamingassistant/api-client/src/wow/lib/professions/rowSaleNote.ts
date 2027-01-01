import { CRAFT_PROFIT_COPY } from "../../data/professions/crafting/craftRouteModeOptions";
import type { RowSale } from "../../types/auctionHouse/rowSale";

/** Why the sale is short of the product's price, when it is. */
export function rowSaleNote(sale: RowSale, made: number): string | null {
  if (sale.gap === "none") return CRAFT_PROFIT_COPY.none;
  if (sale.gap === "thin") return CRAFT_PROFIT_COPY.thin(sale.onSale);
  if (made > sale.onSale) return CRAFT_PROFIT_COPY.flood(sale.onSale);
  return null;
}
