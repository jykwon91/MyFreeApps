import type { TransactionEditSheet } from "./TransactionEditSheet";

/** The two option sheets the scope fields open. */
export type TransactionScopeSheetName = Extract<TransactionEditSheet, "scope" | "spendingCategory">;
