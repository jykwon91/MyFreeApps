import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import type { FinancialAccountFormProblem } from "../types/financial-account/financial-account-form-problem";

/** The words of the add, edit and update-balance forms that the website and the phone say the same way. */
export const FINANCIAL_ACCOUNT_FORM_TEXT = {
  add: "Add account",
  addTitle: "Add account",
  editTitle: "Edit account",
  balanceTitle: "Update balance",
  updateBalance: "Update balance",
  edit: "Edit",
  added: "Account added.",
  saved: "Account saved.",
  balanceSaved: "Balance updated.",
  saveFailed: "Couldn't save the account. Please try again.",
  closeAccount: "Close account",
  reopenAccount: "Reopen account",
  closedToast: "Account closed.",
  reopenedToast: "Account reopened.",
  deleteAccount: "Delete account",
  deleteTitle: "Delete this account?",
  deleteDescription: "Transactions filed under it are kept; they just won't name an account any more.",
  deleted: "Account deleted.",
  deleteFailed: "Couldn't delete the account. Please try again.",
  undo: "Undo",
  undoAltText: "Restore the account you just deleted",
  restoreFailed: "Couldn't restore the account.",
  balanceHint: "What the statement or the bank's app says today. For a card or loan, what you owe.",
  mortgageHint: "Tie this account to a mortgage you already track, so the two are kept together.",
  mortgageNone: "Not linked",
  mortgagesLoading: "Loading mortgages…",
  maskHint: "Only the last 2 to 4 characters — never the full account number.",
} as const;

/** What each form problem says, with the example amount written in the person's own decimal mark. */
export const financialAccountProblemMessages = (decimalSeparator: DecimalSeparator): Record<FinancialAccountFormProblem, string> => ({
  name_required: "Give the account a name.",
  type_required: "Pick the kind of account.",
  mask_format: "Use 2 to 4 letters or digits.",
  not_a_number: `Enter an amount like 1234${decimalSeparator}56 (a minus sign is fine).`,
  needs_balance_date: "Say what date that balance is from.",
});
