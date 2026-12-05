import type { RentReminderTarget } from "./rent-reminder-target";

/** A failed try that may still have reached the tenant, as the operator was shown it. */
export interface RentReminderPossiblySent extends RentReminderTarget {
  /** The send's try number. Echoed back to confirm exactly this try. */
  attempt: number;
}
