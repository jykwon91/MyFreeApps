import { spokenMoney } from "../transactions/transactionDisplay";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";

/** A yearly saving in words, rounded to whole dollars as it is shown: "120 dollars a year", or "between 120 and 300 dollars a year". */
export function spokenSavingsRange(lowCents: number, highCents: number): string {
  const low = Math.round(lowCents / 100);
  const high = Math.round(highCents / 100);
  if (low === high) return `${spokenMoney(low)} ${MESSAGES.perYear}`;
  return `${MESSAGES.spokenRange(spokenMoney(low), spokenMoney(high))} ${MESSAGES.perYear}`;
}
