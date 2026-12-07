import { formatCost, formatPrice } from "../../crafting/matPrices";
import { NO_PRICE_TEXT } from "../../data/prices/priceCopy";
import type { CrateRow } from "../../types/crates/crateRow";

/** The three amounts of "Crate X + Bundle Y − Refund Z": a price, or "no price" for a part that has none. Each app words the labels. */
export function crateBreakdownParts(row: CrateRow): { crate: string; bundle: string; refund: string } {
  return {
    crate: row.cratePrice === null ? NO_PRICE_TEXT : formatCost(row.cratePrice),
    bundle: row.bundleCost === null ? NO_PRICE_TEXT : formatCost(row.bundleCost),
    refund: formatPrice(row.refund),
  };
}
