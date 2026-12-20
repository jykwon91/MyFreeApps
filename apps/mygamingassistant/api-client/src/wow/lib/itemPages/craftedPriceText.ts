import { formatCost } from "../../crafting/matPrices";
import { cheaperWay, makeOrBuyGap } from "../../prices/materialsCost";
import type { MaterialsCost } from "../../types/materialsCost";

/** "Materials for one craft", and how many it makes when that's more than one. */
export function materialsLabel(made: number): string {
  return made > 1 ? `Materials for one craft (makes ${made})` : "Materials for one craft";
}

/** "Cheaper to craft: saves ~3g per craft." / "Cheaper to buy: ~1g less than the materials." Null with no honest answer. */
export function craftedVerdict(cost: MaterialsCost, buyEach: number | undefined, made: number): string | null {
  const way = cheaperWay(cost, buyEach, made);
  if (way === null || buyEach === undefined) return null;
  const gap = formatCost(makeOrBuyGap(cost, buyEach, made));
  return way === "make" ? `Cheaper to craft: saves ${gap} per craft.` : `Cheaper to buy: ${gap} less than the materials.`;
}

/** What an item without an auction price shows in place of a price. Never 0, because 0 would mean free. */
export const NO_AUCTION_PRICE_TEXT = "no auction price";

/** The label on the row that prices the made item. */
export const BUY_ONE_LABEL = "Buy one at the auction house";

/** "~1s 20c", "at least ~1s 20c" when a material has no price, or null when none has (nothing to sum, and 0 would read as free). */
export function materialsSumText(cost: MaterialsCost): string | null {
  if (cost.missing.length === cost.materials) return null;
  return `${cost.missing.length ? "at least " : ""}${formatCost(cost.total)}`;
}

/** What the sum leaves out, or null when every material is counted. */
export function notCountedText(cost: MaterialsCost): string | null {
  if (cost.missing.length === 0 || cost.missing.length === cost.materials) return null;
  return `Not the full cost. Not counted, no auction price: ${cost.missing.join(", ")}`;
}
