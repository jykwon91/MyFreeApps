import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";

/** What a row's buttons do; the list passes none to someone who may only look. */
export interface FinancialAccountRowActions {
  onEdit: (account: FinancialAccount) => void;
  onUpdateBalance: (account: FinancialAccount) => void;
}
