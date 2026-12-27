import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";

export interface UpdateBalanceSheetProps {
  account: FinancialAccount;
  onClose: () => void;
}
