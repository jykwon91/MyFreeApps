import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { decimalTextForKeypad } from "./decimalTextForKeypad";

/** Cents as the text a person would type in their own locale: "1234.5" on a dot keypad, "1234,5" on a comma one. Blank for no amount. */
export function centsToMoneyText(cents: number | null, decimalSeparator: DecimalSeparator): string {
  return decimalTextForKeypad(cents === null ? null : cents / 100, decimalSeparator);
}
