import type { TransactionScope } from "@mybookkeeper/api-client/types/transaction/TransactionScope";

/** What picking in the scope sheets changes on the add and edit forms. */
export interface TransactionScopeChange {
  scope?: TransactionScope;
  spendingCategoryId?: string | null;
}
