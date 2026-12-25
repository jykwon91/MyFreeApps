import type { CashFlowRange } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-range";
import type { LoadMoreMessages } from "@platform/core/types/paging/load-more-messages";

export const CASH_FLOW_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't load your cash flow.",
  loadFailedBody: "Want me to try again?",
  emptyHeading: "No money in or out in this period yet.",
  emptyBody: "Try a longer range, or all of your money.",
  rangeSpoken: { "6m": "6 months", "12m": "12 months", ytd: "Year to date" } satisfies Record<CashFlowRange, string>,
  accountSheetTitle: "Account",
  accountsFailed: "I couldn't load your accounts.",
  monthsTitle: "Month by month",
  totalsTitle: "Totals",
  chartTitle: "Money in and out",
  chartSummary: (range: string, first: string, last: string) => `Money in and out per month, ${first} to ${last}. ${range}.`,
} as const;

/** Months listed under the chart before "Show more months". */
export const CASH_FLOW_MONTHS_PAGE = 12;

export const CASH_FLOW_LOAD_MORE_MESSAGES: LoadMoreMessages = {
  showingCount: (shown, total) => `Showing ${shown} of ${total} months`,
  couldntLoadMore: "I couldn't show more months.",
  loadingMore: "Showing more...",
  tryAgain: "Try again",
  loadMore: "Show more months",
};

/** Placeholder month rows in the loading skeleton. */
export const CASH_FLOW_SKELETON_MONTHS = ["a", "b", "c"];
export const CASH_FLOW_SKELETON_TILES = ["a", "b", "c", "d"];
