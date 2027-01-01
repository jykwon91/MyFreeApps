export const PERSONAL_FINANCES_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't add up your finances.",
  loadFailedBody: "Want me to try again?",
  emptyBody: (isAllTime: boolean) => (isAllTime ? "Nothing has moved through your accounts yet." : "Try another year, or all time."),
  monthHint: "Tap a month to see its figures.",
  monthSpoken: (month: string, figures: { income: string; expenses: string; loans: string | null; net: string }) =>
    `${month}. Income ${figures.income}, expenses ${figures.expenses}${figures.loans ? `, ${figures.loans} of it mortgages and loans` : ""}, net ${figures.net}`,
  closeMonth: "Tap again to close",
  totalsTitle: "Totals",
  chartSummary: (first: string, last: string) => `Income and expenses per month, ${first} to ${last}.`,
  chartCapped: (shown: number, all: number) => `Showing the latest ${shown} of ${all} months. The totals count all ${all}.`,
  share: (percent: number) => `${Math.round(percent)}%`,
  shareSpoken: (label: string, amount: string, percent: number) => `${label}, ${amount}, ${Math.round(percent)} percent`,
  shareBar: (label: string) => `${label}, share of the whole`,
  oneOffSpoken: (payee: string, day: string, amount: string) => `${payee}, ${day}, ${amount}`,
  seeCashFlowHint: "Opens Cash flow",
  rangeHint: "Opens the list of years",
} as const;

/** The picker's value for all time; a year is its own number as text. */
export const PERSONAL_FINANCES_ALL_TIME_CHOICE = "all-time";

/** The most months the bars draw: more than this is too thin to read on a phone. The totals still count every month. */
export const PERSONAL_FINANCES_CHART_MONTHS = 24;

/** Where the page's links go, inside the app. */
export const PERSONAL_FINANCES_ROUTES = { financialAccounts: "/financial-accounts", cashFlow: "/cash-flow" } as const;

/** Placeholders in the loading skeleton, mirroring the loaded cards. */
export const PERSONAL_FINANCES_SKELETON_TOTALS = ["income", "expenses", "net", "average"];
export const PERSONAL_FINANCES_SKELETON_INCOME_ROWS = ["salary", "rent", "one-offs", "other"];
export const PERSONAL_FINANCES_SKELETON_CATEGORY_ROWS = ["a", "b", "c", "d"];
