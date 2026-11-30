import {
  PAYEE_RULE_APPLY_FAILURE_MESSAGES,
  PAYEE_RULE_MESSAGES,
  PAYEE_RULE_SAVE_FAILURE_MESSAGES,
} from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import type { WriteFailureCopy } from "../types/WriteFailureCopy";

/** A rule that no longer exists can't be saved or applied, so "gone" reads like any other failure to try again. */
export const PAYEE_RULE_SAVE_COPY: WriteFailureCopy = { ...PAYEE_RULE_SAVE_FAILURE_MESSAGES, gone: PAYEE_RULE_MESSAGES.couldntSave };

export const PAYEE_RULE_APPLY_COPY: WriteFailureCopy = { ...PAYEE_RULE_APPLY_FAILURE_MESSAGES, gone: PAYEE_RULE_MESSAGES.couldntApply };

/** What the phone adds to the shared payee-rule wording: the busy labels on its buttons. */
export const PAYEE_RULE_PHONE_MESSAGES = {
  applyToPast: "Apply to past payments",
  checking: "Checking…",
} as const;
