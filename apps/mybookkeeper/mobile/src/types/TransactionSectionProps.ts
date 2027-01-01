import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";

export interface TransactionSectionProps {
  transaction: Transaction;
  canWrite: boolean;
}
