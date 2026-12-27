import type { HoldingTotals } from "../types/investments/holding-totals";

/** True when there are holdings and none has a value: the server's total is then a sum of nothing, which is not a value of $0.00. */
export function hasNoKnownValue(totals: HoldingTotals): boolean {
  return totals.known_value_cents === null;
}

/** True when some holdings have a value and some don't, so the total counts only the ones that do. */
export function hasPartialValue(totals: HoldingTotals): boolean {
  return totals.unpriced_count > 0 && totals.known_value_cents !== null;
}
