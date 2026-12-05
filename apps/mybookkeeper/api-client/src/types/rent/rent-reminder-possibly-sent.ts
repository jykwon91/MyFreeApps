import type { RentReminderTarget } from "./rent-reminder-target";

/** A failed try that may still have reached the tenant, as the operator was shown it. */
export interface RentReminderPossiblySent extends RentReminderTarget {
  /** Counts the tries behind the warning. Echoed back to confirm exactly those. */
  attempt: number;
}
