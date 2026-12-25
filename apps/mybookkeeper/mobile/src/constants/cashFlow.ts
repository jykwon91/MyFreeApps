import type { CashFlowRange } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-range";

export const CASH_FLOW_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't load your cash flow.",
  loadFailedBody: "Want me to try again?",
  emptyBody: "Try a longer range, or all of your money.",
  rangeSpoken: { "6m": "6 months", "12m": "12 months", ytd: "Year to date" } satisfies Record<CashFlowRange, string>,
  accountsFailed: "I couldn't load your accounts.",
  monthsTitle: "Month by month",
  totalsTitle: "Totals",
  chartTitle: "Money in and out",
  chartSummary: (range: string, first: string, last: string) => `Money in and out per month, ${first} to ${last}. ${range}.`,
} as const;

/** Placeholder month rows in the loading skeleton. */
export const CASH_FLOW_SKELETON_MONTHS = ["a", "b", "c"];
/** Rows in a month block: money in, money out, mortgages and loans, net. */
export const CASH_FLOW_SKELETON_MONTH_ROWS = ["in", "out", "loans", "net"];
export const CASH_FLOW_SKELETON_TILES = ["a", "b", "c", "d"];
