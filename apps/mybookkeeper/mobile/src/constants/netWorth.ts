import type { LoadMoreMessages } from "@platform/core/types/paging/load-more-messages";
import type { NetWorthRange } from "@mybookkeeper/api-client/types/net-worth/net-worth-range";

export const NET_WORTH_SCREEN_MESSAGES = {
  tryAgain: "Try again",
  retrying: "Trying again...",
  loadFailedHeading: "I couldn't load your net worth.",
  loadFailedBody: "Want me to try again?",
  emptyHeading: "Nothing to add up yet.",
  emptyBody: "Accounts are connected on the website for now. You can add a mortgage here, or a property's value once it's listed.",
  emptyAction: "Add a mortgage",
  noAmount: "—",
  updateLoanLabel: (name: string) => `Update ${name}`,
  editValueLabel: (name: string) => `Edit value, ${name}`,
  addValueLabel: (name: string) => `Add a value, ${name}`,
  accountBalanceOnWebsite: "Update this balance on the website for now.",
  rangeSpoken: { "1m": "1 month", "3m": "3 months", "1y": "1 year", all: "All time" } satisfies Record<NetWorthRange, string>,
  rangeSummary: (range: string, from: string, to: string) => `${range}. From ${from} to ${to}.`,
  showValues: "Show values",
  hideValues: "Hide values",
  lowest: "Lowest",
  highest: "Highest",
  start: "Start",
  latest: "Latest",
  valueSavedFor: (name: string) => `Saved the value of ${name}.`,
  valueRemovedFor: (name: string) => `Removed the value of ${name}.`,
  removing: "Removing…",
} as const;

/** Height of the line chart, and of the space that holds its place while it loads or fails. */
export const NET_WORTH_CHART_HEIGHT = 168;

/** Gridline gaps on the side axis. */
export const NET_WORTH_AXIS_GAPS = 4;

/** The side-axis labels grow with the phone's text size only this far, so they stay within the chart's height. */
export const NET_WORTH_AXIS_MAX_FONT_SCALE = 1.5;

/** The longest amount the screen must show whole: a negative figure with 12 digits, so up to just under a trillion dollars. */
export const NET_WORTH_MONEY_WORST_CASE = "-$999,999,999,999.99";

/** The widest a digit can be, as a fraction of the font size; commas and the point are narrower, so a width worked out with this is an upper bound. */
export const NET_WORTH_DIGIT_WIDTH_EM = 0.6;

/** The narrowest phone content width, in points, an amount has to fit in (a 320-point screen less its side padding). */
export const NET_WORTH_NARROWEST_CONTENT_WIDTH = 288;

/** What share of the room an amount that wrapped is shrunk to, so rounding in the measurement can't leave it a hair too wide. */
export const NET_WORTH_MONEY_FIT_MARGIN = 0.97;

/** An amount shrinks to this fraction of its size and never wraps, so it can't be read as another number when split across lines. Low enough that NET_WORTH_MONEY_WORST_CASE fits the narrowest width at the largest text size. */
export const NET_WORTH_MONEY_MIN_FONT_SCALE = 0.3;

/** Room above and below the plot, so the first and last side labels centre on their gridlines. */
export const NET_WORTH_AXIS_LABEL_PAD = 12;

/** Extra width on the side-label column, so a label exactly as wide as the widest never wraps for a rounding error. */
export const NET_WORTH_AXIS_LABEL_SLACK = 4;

/** Days listed under "Show values" before "Show more". */
export const NET_WORTH_VALUES_PAGE = 30;

export const NET_WORTH_LOAD_MORE_MESSAGES: LoadMoreMessages = {
  showingCount: (shown, total) => `Showing ${shown} of ${total} days`,
  couldntLoadMore: "I couldn't show more days.",
  loadingMore: "Showing more...",
  tryAgain: "Try again",
  loadMore: "Show more days",
};

/** Placeholder rows per group in the loading skeleton. */
export const NET_WORTH_SKELETON_GROUPS = [["a", "b"], ["c"]];
export const NET_WORTH_SKELETON_TILES = ["a", "b"];

export const NET_WORTH_LINE_STROKE = 2;
export const NET_WORTH_AREA_OPACITY = 0.14;
