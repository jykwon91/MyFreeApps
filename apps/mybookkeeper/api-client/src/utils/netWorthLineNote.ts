import { NET_WORTH_MESSAGES as MSG } from "../constants/netWorthMessages";
import type { NetWorthLine } from "../types/net-worth/net-worth-line";
import { formatAccountDate } from "./financialAccountFormat";

/** The small print under a line's amount: why it isn't counted, how old it is, or since when. */
export function netWorthLineNote(line: NetWorthLine, totalCurrency: string): string {
  if (line.amount_cents === null || line.as_of === null) return MSG.noValue;
  if (line.currency !== totalCurrency) return MSG.otherCurrency(line.currency);
  if (!line.in_total) return MSG.notInTotal;
  const date = formatAccountDate(line.as_of);
  return line.is_stale ? MSG.stale(date) : MSG.asOf(date);
}
