import { SHOPPING_SUMMARY_ITEMS } from "../data/professions/crafting/shoppingText";
import { formatCost, type PriceBook } from "./matPrices";
import { itemsWithNoPrice } from "../prices/missingText";
import { SHOPPING_SCOPE, type ShoppingScope } from "../types/shopping/shoppingScope";
import type { ShoppingTotalText } from "../types/shopping/shoppingTotalText";
import type { ShoppingTotal } from "../types/shopping/shoppingTotal";
import type { ShoppingView } from "../types/shopping/shoppingView";
import type { CraftPlace } from "../types/craftPlace";
import type { ResolvedRouteEntry, ShoppingLine } from "../types/crafting";
import { isGathered, matSummary, soldToYou } from "./matSources";
import { shoppingList } from "./shoppingList";

/** The shopping list for the route from your skill (or all of it), grouped and priced the way the route priced it. */
export function shoppingView(
  entries: readonly ResolvedRouteEntry[],
  skill: number | null,
  scope: ShoppingScope,
  place: CraftPlace,
  professionLabel: string,
  priceBook: PriceBook | null | undefined,
): ShoppingView {
  const fromSkill = scope === SHOPPING_SCOPE.mine ? skill : null;
  const list = shoppingList(entries, fromSkill, place.file, professionLabel, (id) => isGathered(place.sources.reagent(id)), priceBook?.buyInstead);
  // A vendor near you beats the auction house, even for what a profession can make (Copper Rod).
  const bought = (line: ShoppingLine) => !line.madeBy || soldToYou(place.sources.reagent(line.id), place.faction);
  const end = entries.reduce((max, e) => Math.max(max, e.kind === "craft" ? e.step.to : 0), 0);
  const costOf = priceBook
    ? (line: ShoppingLine): number | undefined => {
        const unit = priceBook.item(line.id, line.name).price;
        return unit === undefined ? undefined : unit * line.count;
      }
    : undefined;
  return {
    list,
    fromSkill,
    end,
    past: fromSkill !== null && fromSkill >= end,
    top: list.buy.slice(0, SHOPPING_SUMMARY_ITEMS).map((line) => `${line.count} ${line.name}`).join(", "),
    buyOrFarm: list.buy.filter(bought),
    madeByOthers: list.buy.filter((line) => !bought(line)),
    costOf,
  };
}

/** Where to get one line, for the copied list: the easiest ways, as the open list shows. */
export function shoppingLineSource(line: ShoppingLine, place: CraftPlace): string {
  return matSummary({ sources: place.sources.reagent(line.id), madeBy: line.madeBy ?? null }, place);
}

/** What the lines with an auction price add up to, and how many have none. */
export function shoppingTotal(lines: readonly ShoppingLine[], costOf: (line: ShoppingLine) => number | undefined): ShoppingTotal {
  let total = 0;
  let unpriced = 0;
  for (const line of lines) {
    const cost = costOf(line);
    if (cost === undefined) unpriced += 1;
    else total += cost;
  }
  return { total, unpriced };
}

/** "~31g 20s, not counting 2 items with no auction price"; null when no line has a price. */
export function shoppingTotalText(lines: readonly ShoppingLine[], costOf: (line: ShoppingLine) => number | undefined): ShoppingTotalText | null {
  const { total, unpriced } = shoppingTotal(lines, costOf);
  if (unpriced === lines.length) return null;
  return { cost: formatCost(total), rest: unpriced ? `, not counting ${itemsWithNoPrice(unpriced)}` : "" };
}
