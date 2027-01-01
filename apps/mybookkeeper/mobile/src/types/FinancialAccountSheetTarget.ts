import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";

/** Which account form is open over the Financial accounts list, and for which account. */
export type FinancialAccountSheetTarget =
  | { kind: "add" }
  | { kind: "edit"; account: FinancialAccount }
  | { kind: "balance"; account: FinancialAccount };
