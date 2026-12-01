import type { TransactionSelectionRef } from "@mybookkeeper/api-client/types/transaction/TransactionSelectionRef";
import { isFiledForApproval } from "@mybookkeeper/api-client/utils/transactionSelectionRef";
import { isReviewable } from "./transactionDisplay";

/** The website's rule: waiting for review, and filed as approving needs: a property or a split, unless it's personal. */
export function isBulkApprovable(transaction: TransactionSelectionRef): boolean {
  return isFiledForApproval(transaction) && isReviewable(transaction.status);
}
