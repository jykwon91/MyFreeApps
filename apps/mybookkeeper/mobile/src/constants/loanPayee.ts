import { actionFailureCopy } from "../lib/writeFailureCopy";

export const LOAN_PAYEE_MESSAGES = {
  checking: "Checking the payee",
  /** This section isn't refreshed by the screen's pull-down, so a missing transaction doesn't say to pull. */
  gone: "I can't find that transaction anymore. It may have been deleted.",
} as const;

// The default wording ("I couldn't save that. Want to try again?") already matches the labels' tagFailed / untagFailed.
/** Tagging and untagging set a value, so sending either again ends the same as once. A 422's own reason is shown by runWrite. */
export const LOAN_PAYEE_TAG_FAILURE = actionFailureCopy("save that", "safe", { gone: LOAN_PAYEE_MESSAGES.gone });

export const LOAN_PAYEE_UNTAG_FAILURE = actionFailureCopy("put that back", "safe", { gone: LOAN_PAYEE_MESSAGES.gone });
