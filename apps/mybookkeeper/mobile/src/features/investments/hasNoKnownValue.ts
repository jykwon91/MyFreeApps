import type { Holding } from "@mybookkeeper/api-client/types/investments/holding";

/** True when there are holdings and none has a value, so the server's value total (a sum of the known ones) says nothing: it is shown as not available, never as $0. */
export function hasNoKnownValue(holdings: readonly Holding[]): boolean {
  return holdings.length > 0 && holdings.every((holding) => holding.value_cents === null);
}
