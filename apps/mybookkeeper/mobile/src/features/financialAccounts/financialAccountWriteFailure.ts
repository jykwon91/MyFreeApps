import type { FinancialAccountWrite } from "../../types/FinancialAccountWrite";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { writeFailure } from "@mybookkeeper/api-client/utils/writeFailure";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import { actionFailureCopy, deleteFailureCopy, saveFailureCopy } from "../../lib/writeFailureCopy";
import type { WriteFailureCopy } from "../../types/WriteFailureCopy";

const CONFLICT = "That clashes with an account you already have. Check the name and try again.";

const COPY: Record<FinancialAccountWrite, WriteFailureCopy> = {
  create: { ...saveFailureCopy("account", "accounts", true), conflict: CONFLICT },
  update: { ...saveFailureCopy("account", "accounts", false), conflict: CONFLICT },
  delete: deleteFailureCopy("account"),
  restore: { ...actionFailureCopy("restore that account", "safe"), invalid: MESSAGES.restoreFailed, other: MESSAGES.restoreFailed },
};

/**
 * What to tell the person when an account write didn't go through. The server's own reason is shown only
 * for a refused value (422); every other failure is worded by its status, and a lost answer after a create
 * says where to check, since trying again could add the account twice.
 */
export function financialAccountWriteFailure(error: unknown, write: FinancialAccountWrite): string {
  const copy = COPY[write];
  const reason = writeFailure(error);
  return reason === "invalid" ? rejectedWriteDetail(error, copy.invalid) : copy[reason];
}
