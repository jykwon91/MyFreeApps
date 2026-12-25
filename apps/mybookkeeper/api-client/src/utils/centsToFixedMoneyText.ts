import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";

/** Cents as dollars with exactly two decimals in the keypad's own mark: 430 is "4.30" on a dot keypad, "4,30" on a comma one. */
export function centsToFixedMoneyText(cents: number, decimalSeparator: DecimalSeparator): string {
  return (cents / 100).toFixed(2).replace(".", decimalSeparator);
}
