import type { ShoppingList } from "../../crafting/shoppingList";
import type { ShoppingLine } from "../crafting";

/** The shopping list as a screen shows it: the list, how far the route runs, and how each line is grouped and priced. */
export interface ShoppingView {
  list: ShoppingList;
  /** The skill the list starts from; null = the whole route. */
  fromSkill: number | null;
  /** The last skill the route reaches. */
  end: number;
  /** The skill is at or past the end of the route: nothing is left to buy. */
  past: boolean;
  /** The first few items, for the line under the title: "24 Linen Cloth, 6 Rune Thread…". */
  top: string;
  /** Lines to buy or farm: a vendor near you beats the auction house, even for what a profession can make. */
  buyOrFarm: readonly ShoppingLine[];
  /** Lines another profession makes (buy at the auction house). */
  madeByOthers: readonly ShoppingLine[];
  /** Copper for the whole line; undefined = no auction price. Absent when there are no prices at all. */
  costOf: ((line: ShoppingLine) => number | undefined) | undefined;
}
