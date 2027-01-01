/** A shopping total as words: the cost, and what it leaves out ("", or ", not counting 2 items with no auction price"). */
export interface ShoppingTotalText {
  cost: string;
  rest: string;
}
