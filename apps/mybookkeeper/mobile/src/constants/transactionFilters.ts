import { DEFAULT_TRANSACTION_SORT_DIRECTION, DEFAULT_TRANSACTION_SORT_FIELD } from "@mybookkeeper/api-client/constants/transactionSort";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import { TRANSACTION_TYPES as ALL_TRANSACTION_TYPES, TRANSACTION_TYPE_LABELS } from "@mybookkeeper/api-client/constants/transactionTypes";
import type { TransactionFilters } from "../types/TransactionFilters";
import type { TransactionPeriod } from "../types/TransactionPeriod";
import type { TransactionView } from "../types/TransactionView";

export const TRANSACTION_VIEW = { ALL: "all", REVIEW: "review" } as const satisfies Record<string, TransactionView>;
export const TRANSACTION_PERIOD = {
  ALL: "all",
  THIS_MONTH: "thisMonth",
  LAST_MONTH: "lastMonth",
  THIS_YEAR: "thisYear",
  LAST_YEAR: "lastYear",
  CUSTOM: "custom",
} as const satisfies Record<string, TransactionPeriod>;

export const UNASSIGNED_PROPERTY = "unassigned";
/** A day as the API writes it, "YYYY-MM-DD". */
export const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const SEARCH_DEBOUNCE_MS = 300;
/** A month as the API writes it, "YYYY-MM". */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const NO_FILTERS: TransactionFilters = {
  view: TRANSACTION_VIEW.ALL,
  period: TRANSACTION_PERIOD.ALL,
  month: null,
  startDate: null,
  endDate: null,
  type: null,
  propertyId: null,
  accountId: null,
  category: null,
  vendor: "",
  status: null,
  taxRelevant: null,
  scope: null,
  sortBy: DEFAULT_TRANSACTION_SORT_FIELD,
  sortDir: DEFAULT_TRANSACTION_SORT_DIRECTION,
};

export const ACCOUNT_FILTER = {
  title: "Account",
} as const;

export const STATUS_FILTER = {
  title: "Status",
  any: "Any status",
} as const;

export const SCOPE_FILTER = {
  title: "Scope",
  any: "All scopes",
} as const;

export const TAX_FILTER = {
  title: "In your tax report",
  either: "Either",
  included: "In tax report",
  leftOut: "Not in tax report",
} as const;

export const TRANSACTION_VIEW_OPTIONS: readonly { value: TransactionView; label: string }[] = [
  { value: TRANSACTION_VIEW.ALL, label: "All" },
  { value: TRANSACTION_VIEW.REVIEW, label: "To review" },
];

export const TRANSACTION_PERIOD_OPTIONS: readonly { value: TransactionPeriod; label: string }[] = [
  { value: TRANSACTION_PERIOD.ALL, label: "All time" },
  { value: TRANSACTION_PERIOD.THIS_MONTH, label: "This month" },
  { value: TRANSACTION_PERIOD.LAST_MONTH, label: "Last month" },
  { value: TRANSACTION_PERIOD.THIS_YEAR, label: "This year" },
  { value: TRANSACTION_PERIOD.LAST_YEAR, label: "Last year" },
];

/** How the list's summary line names a type filter. */
export const TYPE_FILTER_SUMMARY: Record<TransactionType, string> = {
  income: "Income",
  expense: "Expenses",
  transfer: "Transfers",
};

export const TRANSACTION_TYPES: readonly { value: TransactionType; label: string }[] = ALL_TRANSACTION_TYPES.map(
  (value) => ({ value, label: TRANSACTION_TYPE_LABELS[value] }),
);
