import type { MonthlyExpenseRange } from "@mybookkeeper/api-client/types/monthly-expenses/monthly-expense-range";
import type { LoadMoreMessages } from "@platform/core/types/paging/load-more-messages";

export const MONTHLY_EXPENSES_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't load your monthly expenses.",
  loadFailedBody: "Want me to try again?",
  emptyHeading: "Nothing spent in these months yet.",
  emptyBody: "Try a longer range, or all of your money.",
  rangeSpoken: { "3m": "3 months", "6m": "6 months", "12m": "12 months" } satisfies Record<MonthlyExpenseRange, string>,
  openCategory: (label: string) => `${label}, show the payments`,
  closeCategory: (label: string) => `${label}, hide the payments`,
  categorySummary: (label: string, average: string, share: number) => `${label}, ${average} a month, ${share}% of spending`,
  shareBar: (label: string) => `Share of spending, ${label}`,
  detailLoading: (label: string) => `Loading payments for ${label}…`,
} as const;

/** Payees listed under a heading before "Show more payees", and payments before "Show more payments". */
export const MONTHLY_EXPENSE_PAYEES_PAGE = 5;
export const MONTHLY_EXPENSE_PAYMENTS_PAGE = 10;

export const MONTHLY_EXPENSE_PAYEES_LOAD_MORE: LoadMoreMessages = {
  showingCount: (shown, total) => `Showing ${shown} of ${total} payees`,
  couldntLoadMore: "I couldn't show more payees.",
  loadingMore: "Showing more...",
  tryAgain: "Try again",
  loadMore: "Show more payees",
};

export const MONTHLY_EXPENSE_PAYMENTS_LOAD_MORE: LoadMoreMessages = {
  showingCount: (shown, total) => `Showing ${shown} of ${total} payments`,
  couldntLoadMore: "I couldn't show more payments.",
  loadingMore: "Showing more...",
  tryAgain: "Try again",
  loadMore: "Show more payments",
};

/** Placeholder rows in the loading skeleton. */
export const MONTHLY_EXPENSES_SKELETON_CATEGORIES = ["a", "b", "c", "d"];
export const MONTHLY_EXPENSES_SKELETON_MONTHS = ["a", "b", "c"];
