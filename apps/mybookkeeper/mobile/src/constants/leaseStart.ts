import { actionFailureCopy } from "../lib/writeFailureCopy";

/** Copy for the start date of a lease that has none (an older import): on the lease screen. */
export const LEASE_START_MESSAGES = {
  cardTitle: "Start date",
  label: "Lease starts",
  missingWarning: "This lease has no start date, so it can't be placed in time: it counts as the oldest lease and covers every payment date. Set the date it starts below.",
  missingWarningViewer: "This lease has no start date, so it can't be placed in time: it counts as the oldest lease and covers every payment date.",
  save: "Save start date",
  saving: "Saving…",
  saved: "Start date saved.",
  confirmTitle: "Set the start date?",
  confirmBody: (date: string) => `This lease will start on ${date}. It can't be changed afterwards, so check it.`,
  confirmCancel: "Go back",
  confirmSet: "Set start date",
} as const;

export const LEASE_START_FAILURE = actionFailureCopy("save the start date", "safe", {
  invalid: "That start date didn't go through. It can't be after the lease's end date, and a lease that already has a start can't be changed here. Pull down to refresh.",
});
