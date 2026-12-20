import { formatCost } from "../crafting/matPrices";
import { cheaperWay, makeOrBuyGap } from "../prices/materialsCost";
import type { MaterialsCost } from "../types/materialsCost";

/** "Cheaper to cook: saves ~40c on each one." Null when the ingredients or the food have no price to compare. */
export function cookOrBuyVerdict(cook: MaterialsCost, buy: number | undefined): string | null {
  const way = cheaperWay(cook, buy);
  if (way === null || buy === undefined) return null;
  const saved = formatCost(makeOrBuyGap(cook, buy));
  return way === "make" ? `Cheaper to cook: saves ${saved} on each one.` : `Cheaper to buy: ${saved} less than the ingredients.`;
}
