import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { centsToFixedMoneyText } from "./centsToFixedMoneyText";
import { decimalTextForKeypad } from "./decimalTextForKeypad";

/**
 * ``"11.6000"`` → ``"11.6"`` in the keypad's own mark ("11,6" on a comma keypad). Null when blank.
 *
 * A number input normalizes its own value on edit, so the padded form makes an untouched field
 * look dirty. The trimmed string is numerically identical, and the backend's four-decimal limit
 * is a maximum.
 */
export function rateInputText(value: string | null, decimalSeparator: DecimalSeparator): string | null {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? decimalTextForKeypad(parsed, decimalSeparator) : null;
}

export function wholeNumberInputText(value: number | null): string | null {
  return value === null ? null : String(value);
}

/** Stored cents as dollars with two decimals in the keypad's own mark. Null when there is no amount. */
export function dollarsInputText(cents: number | null, decimalSeparator: DecimalSeparator): string | null {
  return cents === null ? null : centsToFixedMoneyText(cents, decimalSeparator);
}
