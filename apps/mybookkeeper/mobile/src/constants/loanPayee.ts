import { LOAN_PAYEE_LABELS } from "@mybookkeeper/api-client/constants/loanPayeeLabels";
import type { LoanPayeeKind } from "@mybookkeeper/api-client/types/loan-payee/loan-payee-kind";
import { actionFailureCopy } from "../lib/writeFailureCopy";

/** The kinds a payee can be counted as, so no code compares them as bare strings. */
export const LOAN_PAYEE_KIND = {
  mortgage: "mortgage",
  loan: "loan",
} as const satisfies Record<string, LoanPayeeKind>;

/** Tagging and untagging set a value, so sending either again ends the same as once. A 422's own reason is shown by runWrite. */
export const LOAN_PAYEE_TAG_FAILURE = actionFailureCopy("save that", "safe", {
  invalid: LOAN_PAYEE_LABELS.tagFailed,
  other: LOAN_PAYEE_LABELS.tagFailed,
});

export const LOAN_PAYEE_UNTAG_FAILURE = actionFailureCopy("put that back", "safe", {
  invalid: LOAN_PAYEE_LABELS.untagFailed,
  other: LOAN_PAYEE_LABELS.untagFailed,
});
