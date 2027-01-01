/** Cents as dollars with a "." and no trailing zeros ("1234.5"), or blank for no amount. Use centsToMoneyText for anything a person edits. */
export function centsToBalanceText(cents: number | null): string {
  return cents === null ? "" : String(cents / 100);
}
