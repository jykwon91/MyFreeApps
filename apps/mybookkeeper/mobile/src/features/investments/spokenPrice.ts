import { trimDecimal } from "@mybookkeeper/api-client/utils/holdingForm";
import { formatPrice } from "@mybookkeeper/api-client/utils/holdingFormat";
import { INVESTMENTS_SCREEN_MESSAGES as MESSAGES } from "../../constants/investments";
import { spokenBalance } from "../money/moneySpeech";

const CENTS_DIGITS = 2;

/**
 * A per-share price as a screen reader should say it. Dollars and cents are read as such; a fund's price with
 * sub-cent digits is read digit for digit, since "250 dollars and 12 cents" would drop them. Another currency has
 * no spoken form here, so it is read as printed.
 */
export function spokenPrice(price: string, currency: string): string {
  const digits = trimDecimal(price);
  const decimals = digits.split(".")[1]?.length ?? 0;
  if (currency !== "USD") return formatPrice(price, currency);
  if (decimals <= CENTS_DIGITS) return spokenBalance(Math.round(Number(digits) * 100), currency);
  return MESSAGES.spokenDollars(digits);
}
