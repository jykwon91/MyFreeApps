import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";

/**
 * A decimal the server sent ("1200.50", or a number) as the text a person would type on their own
 * keypad: "1200,50" on a comma keypad. Left alone otherwise, so a "." keypad sees what the server sent.
 * Blank for no value. Never hand a "." amount to a comma keypad: the form would read "250.505" as 250,505.
 */
export function decimalTextForKeypad(value: string | number | null | undefined, decimalSeparator: DecimalSeparator): string {
  if (value === null || value === undefined) return "";
  return String(value).replace(".", decimalSeparator);
}
