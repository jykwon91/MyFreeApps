import { isBefore, parseISO, startOfToday } from "date-fns";
import { formatLoanDate } from "@mybookkeeper/api-client/utils/mortgageFormat";

/** The caveat on an adjustable loan: the result holds today's rate for the whole loan. */
export function armRateNote(fixedUntil: string | null): string {
  const assumption = "This assumes today's rate for the whole loan.";
  if (fixedUntil === null) return `${assumption} An adjustable rate can change.`;
  const date = formatLoanDate(fixedUntil);
  if (isBefore(parseISO(fixedUntil), startOfToday())) {
    return `${assumption} It may already have changed: the fixed period ended ${date}.`;
  }
  return `${assumption} It can change after ${date}.`;
}
