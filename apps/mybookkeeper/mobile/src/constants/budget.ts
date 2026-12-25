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
} as const;

/** What a failed budget write says; the server's own wording can be a developer string, so only a 422's reason is shown. */
export const BUDGET_WRITE_MESSAGES = {
  viewOnly: "You have view-only access, so I can't save this.",
  demo: "This is a demo workspace, so I can't save changes here.",
  gone: "That category is gone, so I can't save a budget for it.",
  unsure: unsureRepeatableMessage("the budget saved"),
} as const;

/** Where the screen's links go, inside the app. */
export const BUDGET_ROUTES = { spendingCategories: "/spending-categories" } as const;

/** Placeholders in the loading skeleton, mirroring the loaded cards. */
export const BUDGET_SKELETON_TOTAL_ROWS = ["budgeted", "spent", "left"];
export const BUDGET_SKELETON_CATEGORY_ROWS = ["a", "b", "c", "d"];
