import { formatCost, formatNet } from "../../crafting/matPrices";

/** "Estimated cost to 300: ~48g", "… to reach skill 175: ~12g", or why there's no estimate yet. */
export function routeTotalText(total: number, reach: number, unknown: boolean, stopsAtChoice: boolean, profit: boolean): string {
  const amount = profit ? formatNet(total) : formatCost(total);
  const label = profit ? "Estimated net to" : "Estimated cost to";
  if (!unknown) return `${label} ${reach}: ${amount}`;
  const past = stopsAtChoice ? "you pick a recipe, so it isn't counted" : "a row needs something with no auction price";
  if (total !== 0) return `${label} reach skill ${reach}: ${amount}. Past that, ${past}.`;
  if (stopsAtChoice) return "Your next row is a choice of recipes, so there's no estimate for it.";
  return "Your next row needs something with no auction price, so there's no estimate yet.";
}

/** "Priced 8 of 9 materials automatically · 1 you set yourself." */
export function routeBasisText(autoPriced: number, materials: number, overridden: number): string {
  const own = overridden ? ` · ${overridden} you set yourself` : "";
  return `Priced ${autoPriced} of ${materials} materials automatically${own}.`;
}
