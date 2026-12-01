import type { TransactionSheetConfig } from "./TransactionSheetConfig";

/** The scope form's two option sheets, and what the personal category picker reads. */
export interface TransactionScopeSheets {
  scope: TransactionSheetConfig;
  spendingCategory: TransactionSheetConfig;
  spendingCategoryLabel: string;
}
