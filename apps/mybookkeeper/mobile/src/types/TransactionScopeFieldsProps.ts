import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";
import type { TransactionScopeSheetName } from "./TransactionScopeSheetName";

export interface TransactionScopeFieldsProps {
  scope: TransactionScope;
  /** What the personal category picker reads; only shown while the scope is personal. */
  spendingCategoryLabel: string;
  onOpenSheet: (sheet: TransactionScopeSheetName) => void;
}
