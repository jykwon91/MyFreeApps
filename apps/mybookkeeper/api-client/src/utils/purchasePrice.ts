import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { normalizeMoneyText } from "./normalizeMoneyText";

/** Numeric(12, 2) on the server: anything at or above this doesn't fit. */
const PURCHASE_PRICE_LIMIT = 10_000_000_000;

/**
 * Typed purchase price ("$250,000", or "250000,50" on a comma keypad) as the decimal string the API
 * takes ("250000.00"), or null when blank, unreadable or not a positive amount that fits.
 */
export function cleanPurchasePrice(text: string, decimalSeparator: DecimalSeparator): string | null {
  const amount = normalizeMoneyText(text, decimalSeparator);
  if (!amount) return null;
  const value = Number(amount);
  if (value <= 0 || value >= PURCHASE_PRICE_LIMIT) return null;
  return value.toFixed(2);
}
