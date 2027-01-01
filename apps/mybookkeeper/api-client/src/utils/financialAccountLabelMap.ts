import type { FinancialAccount } from "../types/financial-account/financial-account";
import { financialAccountLabel } from "./financialAccountLabel";

/** Each account's picker label by id, to name the account a transaction row moved money in. */
export function financialAccountLabelMap(accounts: readonly FinancialAccount[]): Map<string, string> {
  return new Map(accounts.map((account) => [account.id, financialAccountLabel(account)]));
}
