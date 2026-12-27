import type { Holding } from "../types/investments/holding";

/** How many holdings have no value (no price on record), so the server's value total leaves them out. */
export function countHoldingsWithoutValue(holdings: readonly Holding[]): number {
  return holdings.filter((holding) => holding.value_cents === null).length;
}

/** True when there are holdings and none has a value: the server's total is then a sum of nothing, which is not a value of $0.00. */
export function hasNoKnownValue(holdings: readonly Holding[]): boolean {
  return holdings.length > 0 && countHoldingsWithoutValue(holdings) === holdings.length;
}
