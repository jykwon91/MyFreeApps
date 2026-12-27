import { TRANSACTION_ACCOUNT_MESSAGES as MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import { financialAccountLabel } from "@mybookkeeper/api-client/utils/financialAccountLabel";
import { selectableFinancialAccounts } from "@mybookkeeper/api-client/utils/groupFinancialAccounts";
import { NONE_OPTION_VALUE } from "../../constants/transactionEdit";
import type { TransactionAccountValues } from "../../types/TransactionAccountValues";
import type { TransactionChoice } from "../../types/TransactionChoice";

/** "No account", then the open accounts and the one the row already names, so editing an old row never drops it. */
export function accountChoices(accounts: readonly FinancialAccount[], currentId: string | null): TransactionChoice[] {
  return [
    { value: NONE_OPTION_VALUE, label: MESSAGES.none },
    ...selectableFinancialAccounts(accounts, currentId).map((account) => ({ value: account.id, label: financialAccountLabel(account) })),
  ];
}

/** What a picker shows for its account: the label, or why there isn't one yet. */
export function accountValueLabel(accountId: string | null, accountNames: ReadonlyMap<string, string> | null, loadFailed: boolean): string {
  if (accountId === null) return MESSAGES.none;
  if (accountNames) return accountNames.get(accountId) ?? MESSAGES.unknown;
  return loadFailed ? MESSAGES.loadFailed : MESSAGES.loading;
}

/** The label of one of the two account pickers: a transfer names where it left and where it arrived. */
export function accountFieldLabel(field: keyof TransactionAccountValues, isTransfer: boolean): string {
  if (field === "transferToAccountId") return MESSAGES.toLabel;
  return isTransfer ? MESSAGES.fromLabel : MESSAGES.label;
}
