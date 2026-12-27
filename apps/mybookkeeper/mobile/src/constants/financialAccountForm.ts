import { FINANCIAL_ACCOUNT_FORM_TEXT as FORM_TEXT } from "@mybookkeeper/api-client/constants/financialAccountFormText";
import { FINANCIAL_ACCOUNT_TYPE_LABELS, FINANCIAL_ACCOUNT_TYPES } from "@mybookkeeper/api-client/constants/financialAccountTypes";
import type { SheetOption } from "@platform/mobile";

/** The kinds of account, assets first and then what you owe, the order the website lists them in. */
export const FINANCIAL_ACCOUNT_TYPE_OPTIONS: readonly SheetOption<string>[] = FINANCIAL_ACCOUNT_TYPES.map((type) => ({
  value: type,
  label: FINANCIAL_ACCOUNT_TYPE_LABELS[type],
}));

/** A balance can be below zero, and iOS's decimal pad has no minus key, so the balance gets the keyboard that does. */
export const FINANCIAL_ACCOUNT_BALANCE_KEYBOARD = "numbers-and-punctuation" as const;

/** The phone's own words around the account forms; the ones the website says too are `FINANCIAL_ACCOUNT_FORM_TEXT` in the api-client. */
export const FINANCIAL_ACCOUNT_FORM_MESSAGES = {
  ...FORM_TEXT,
  name: "Name",
  namePlaceholder: "For example Everyday Checking",
  type: "Kind of account",
  typeSheetTitle: "What kind of account is this?",
  typeNone: "Choose a kind",
  institution: "Bank or institution",
  institutionPlaceholder: "For example Test Bank",
  mask: "Last digits",
  maskPlaceholder: "4821",
  mortgage: "Linked mortgage",
  mortgagesFailed: "I couldn't load your mortgages.",
  showMoreMortgages: "Show more mortgages",
  loadingMoreMortgages: "Loading more mortgages",
  balance: "Balance ($)",
  balanceAsOf: "Balance as of",
  saveNew: "Save account",
  saveEdit: "Save changes",
  saveBalance: "Save balance",
  saving: "Saving...",
  closing: "Closing...",
  reopening: "Reopening...",
  deleting: "Deleting...",
  restoring: "Restoring...",
  restored: "Account restored.",
  restoreMortgageUnavailable: "I couldn't restore that account because its mortgage is no longer available to link.",
  cancel: "Cancel",
  deleteConfirm: "Delete",
  addAccountHint: "Add an account by hand",
  updateBalanceLabel: (account: string) => `Update the balance of ${account}`,
  editLabel: (account: string) => `Edit ${account}`,
} as const;
