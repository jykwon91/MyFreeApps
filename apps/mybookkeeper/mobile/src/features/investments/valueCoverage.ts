import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";

/** True when there are holdings and none has a value, so the server's value total (a sum of the known ones) says nothing: it is shown as not available, never as $0. */
export function hasNoKnownValue(holdings: readonly Holding[]): boolean {
  return holdings.length > 0 && holdings.every((holding) => holding.value_cents === null);
}

/** True when some holdings have a value and some don't: the server's total counts only the ones that do, which the totals say. */
export function hasPartialValue(holdings: readonly Holding[]): boolean {
  return holdings.some((holding) => holding.value_cents === null) && !hasNoKnownValue(holdings);
}
