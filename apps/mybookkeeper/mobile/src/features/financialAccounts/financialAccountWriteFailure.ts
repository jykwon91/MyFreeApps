import type { FinancialAccountWrite } from "../../types/FinancialAccountWrite";
import { rejectedWriteDetail } from "@mybookkeeper/api-client/utils/rejectedWriteDetail";
import { writeFailure } from "@mybookkeeper/api-client/utils/writeFailure";
import { FINANCIAL_ACCOUNT_FORM_MESSAGES as MESSAGES } from "../../constants/financialAccountForm";
import { actionFailureCopy, deleteFailureCopy, saveFailureCopy } from "../../lib/writeFailureCopy";
import type { WriteFailureCopy } from "../../types/WriteFailureCopy";

/** The server never answers a create or change with a clash (a mortgage problem is a 422 with its own reason), so a 409 gets the general retry copy. */
function saveCopy(isNew: boolean): WriteFailureCopy {
  const copy = saveFailureCopy("account", "accounts", isNew);
  return { ...copy, conflict: copy.other };
}

const COPY: Record<FinancialAccountWrite, WriteFailureCopy> = {
  create: saveCopy(true),
  update: saveCopy(false),
  delete: deleteFailureCopy("account"),
  restore: { ...actionFailureCopy("restore that account", "safe"), conflict: MESSAGES.restoreMortgageUnavailable, invalid: MESSAGES.restoreFailed, other: MESSAGES.restoreFailed },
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
