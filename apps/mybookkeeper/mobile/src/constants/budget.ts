import { BUDGET_AMOUNT_MAX_CENTS } from "@mybookkeeper/api-client/constants/budget";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";

/** Words the phone's Budget screen adds to the website's (BUDGET_MESSAGES). */
export const BUDGET_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't load your budget.",
  loadFailedBody: "Want me to try again?",
  emptyHeading: "Nothing to budget yet.",
  totalsTitle: "Totals",
  overBy: "Over budget by",
  categoriesTitle: "Categories",
  previousMonth: (month: string) => `Previous month, ${month}`,
  nextMonth: (month: string) => `Next month, ${month}`,
  ofBudget: (budget: string) => `of ${budget}`,
  editHint: "Opens the budget editor",
  sheetTitle: "Monthly budget",
  amountTooHigh: `Use ${formatAccountBalance(BUDGET_AMOUNT_MAX_CENTS, "USD")} or less.`,
  overBudgetCategories: (count: number) => (count === 1 ? "1 category over budget" : `${count} categories over budget`),
  emptyWhileRoleLoads: "No spending or categories this month.",
  emptyForViewer: "No personal spending categories have been set up yet.",
  announceOverBy: (amount: string) => `over budget by ${amount}`,
  announceLeft: (amount: string) => `${amount} left`,
  announceNoBudgets: (spent: string) => `no budgets set, ${spent} spent`,
  nothingToBudget: "nothing to budget yet",
  monthCouldntLoad: "couldn't load",
} as const;

/** What a failed budget write says; the server's own wording can be a developer string, so only a 422's reason is shown. */
export const BUDGET_WRITE_MESSAGES = {
  viewOnly: "You have view-only access, so I can't save this.",
  demo: "This is a demo workspace, so I can't save changes here.",
  gone: "That category is gone, so I can't save a budget for it.",
  archived: "That category is archived, so it can't have a budget.",
  unsure: unsureRepeatableMessage("the budget saved"),
} as const;

/** Where the screen's links go, inside the app. */
export const BUDGET_ROUTES = { spendingCategories: "/spending-categories" } as const;

/** Placeholders in the loading skeleton, mirroring the loaded cards. */
export const BUDGET_SKELETON_TOTAL_ROWS = ["budgeted", "spent", "left"];
export const BUDGET_SKELETON_CATEGORY_ROWS = ["a", "b", "c", "d"];
