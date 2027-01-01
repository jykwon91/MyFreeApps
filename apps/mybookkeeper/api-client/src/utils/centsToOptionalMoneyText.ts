import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { centsToMoneyText } from "./centsToMoneyText";

/** Like centsToMoneyText, but null stays null: a read document that found no amount fills nothing in. */
export function centsToOptionalMoneyText(cents: number | null, decimalSeparator: DecimalSeparator): string | null {
  return cents === null ? null : centsToMoneyText(cents, decimalSeparator);
}
