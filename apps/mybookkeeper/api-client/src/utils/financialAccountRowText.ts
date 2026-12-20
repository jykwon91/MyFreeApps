import { FINANCIAL_ACCOUNT_ROW_TEXT as TEXT } from "../constants/financialAccountRowText";
import { FINANCIAL_ACCOUNT_TYPE_LABELS } from "../constants/financialAccountTypes";
import type { FinancialAccount } from "../types/financial-account/financial-account";
import { formatAccountBalance, formatAccountDate } from "./financialAccountFormat";

/** "Checking · Chase · Synced from your bank": what kind of account it is and where it comes from. */
export function financialAccountDetails(
  account: Pick<FinancialAccount, "account_type" | "institution_name" | "plaid_item_id">,
): string {
  return [
    FINANCIAL_ACCOUNT_TYPE_LABELS[account.account_type],
    account.institution_name,
    account.plaid_item_id !== null ? TEXT.syncedFromBank : null,
  ].filter(Boolean).join(" · ");
}

/** The balance as the statement shows it, or a dash when none has been entered. */
export function financialAccountBalanceText(
  account: Pick<FinancialAccount, "current_balance_cents" | "currency">,
): string {
  return account.current_balance_cents === null ? "—" : formatAccountBalance(account.current_balance_cents, account.currency);
}

/** When the balance was true, or that the account is closed, or that it has none yet. */
export function financialAccountBalanceNote(
  account: Pick<FinancialAccount, "closed_on" | "balance_as_of">,
): string {
  if (account.closed_on !== null) return TEXT.closedOn(formatAccountDate(account.closed_on));
  if (account.balance_as_of === null) return TEXT.noBalance;
  return TEXT.balanceAsOf(formatAccountDate(account.balance_as_of));
}
