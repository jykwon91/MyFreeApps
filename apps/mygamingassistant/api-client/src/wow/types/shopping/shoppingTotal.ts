/** What the priced lines of a shopping list add up to. */
export interface ShoppingTotal {
  /** Copper across the lines that have an auction price. */
  total: number;
  /** Lines with no auction price, left out of `total`. */
  unpriced: number;
}
