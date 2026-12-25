import { monthOf } from "@mybookkeeper/api-client/utils/monthText";

/** The month it is on the phone's own clock, as "YYYY-MM". Read in UTC it would be the wrong month for hours either side of a month's end. */
export function thisMonth(now: Date = new Date()): string {
  return monthOf(now);
}
