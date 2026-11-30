import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

export interface TransactionLoanPayeeSectionProps {
  transaction: Transaction;
  canWrite: boolean;
}
