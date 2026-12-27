import { FINANCIAL_ACCOUNT_FORM_TEXT as FORM_TEXT, financialAccountProblemMessages } from "@mybookkeeper/api-client/constants/financialAccountFormText";
import { FINANCIAL_ACCOUNT_LIST_TEXT as LIST_TEXT } from "@mybookkeeper/api-client/constants/financialAccountListText";
import { NUMBER_INPUT_DECIMAL_SEPARATOR } from "@platform/ui/constants/number-input-decimal-separator";

export const FINANCIAL_ACCOUNT_MESSAGES = {
  ...FORM_TEXT,
  pageTitle: "Financial Accounts",
  pageSubtitle: "Your bank, card, loan and investment accounts, and what they add up to.",
  assets: LIST_TEXT.assets,
  liabilities: LIST_TEXT.liabilities,
  closed: LIST_TEXT.closed,
  totalAssets: LIST_TEXT.totalAssets,
  totalLiabilities: LIST_TEXT.totalLiabilities,
  totalNet: LIST_TEXT.totalNet,
  totalsNote: LIST_TEXT.totalsNote,
  noTotalsYet: LIST_TEXT.noTotalsYet,
  emptyList: "No accounts yet. Add your checking, savings, cards and loans to see what you have and what you owe in one place.",
  emptyListAction: "Add your first account",
  emptyListViewer: "No accounts yet.",
  loadFailed: "Couldn't load your accounts.",
  loading: "Loading accounts…",
  seeNetWorth: "See your net worth",
  viewTransactions: "Transactions",
} as const;

export const FINANCIAL_ACCOUNT_PROBLEM_MESSAGES = financialAccountProblemMessages(NUMBER_INPUT_DECIMAL_SEPARATOR);
