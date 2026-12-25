import { formatAccountBalance, formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { spokenMoney } from "../transactions/transactionDisplay";

const SPOKEN_CURRENCY = "USD";

/** An amount as words, so a minus sign is never skipped or misread. Another currency has no spoken form here, so its figure is read as shown after "minus". */
export function spokenBalance(cents: number, currency: string): string {
  const sign = cents < 0 ? "minus " : "";
  if (currency === SPOKEN_CURRENCY) return `${sign}${spokenMoney(cents / 100)}`;
  return `${sign}${formatAccountBalance(Math.abs(cents), currency)}`;
}

/** "Nov 5, 2026" is read as written; a screen reader says it well. */
export function spokenDay(day: string): string {
  return formatAccountDate(day);
}
