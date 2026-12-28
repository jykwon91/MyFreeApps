import type { SavingsCategory } from "@mybookkeeper/api-client/types/savings/savings-category";
import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";

/** Words the phone's Savings screen adds to the website's (SAVINGS_MESSAGES). */
export const SAVINGS_SCREEN_MESSAGES = {
  tryAgain: "Try again",
  retrying: "Trying again...",
  loadFailedHeading: "I couldn't load your savings ideas.",
  loadFailedBody: "Want me to try again?",
  emptyHeading: "No ideas yet.",
  perYear: "a year",
  spokenRange: (low: string, high: string) => `between ${low} and ${high}`,
  detailsHint: "Shows or hides how it works",
  keepIdea: "Keep it",
  dismissTitle: "Dismiss this idea?",
  dismissBody: "It leaves your list, and a later research run won't bring it back.",
  ideaGone: "That idea is gone, so I can't update it.",
  sourceOpens: "Opens in your browser",
  finished: (count: number) => `Research finished. ${count === 1 ? "1 open idea" : `${count} open ideas`}.`,
  expiresSpoken: (date: string) => `ends ${date}`,
} as const;

/** What a failed Savings write says; the server's own wording can be a developer string, so only a refusal's reason is shown. */
export const SAVINGS_WRITE_MESSAGES = {
  viewOnly: "You have view-only access, so I can't save this.",
  demo: "This is a demo workspace, so I can't save changes here.",
  settingUnsure: unsureRepeatableMessage("daily research was switched"),
  ideaUnsure: unsureRepeatableMessage("that idea was updated"),
  researchUnsure: "I didn't get an answer, so I'm not sure research started. Check this page before trying again.",
} as const;

/** Where an idea's category has its own screen in the app. */
export const SAVINGS_CATEGORY_ROUTES: Partial<Record<SavingsCategory, { href: "/mortgages" | "/utility-plans"; label: string }>> = {
  mortgage: { href: "/mortgages", label: "See your mortgages" },
  utilities: { href: "/utility-plans", label: "Compare your utility plans" },
};

/** Placeholders in the loading skeleton, mirroring the loaded screen. */
export const SAVINGS_SKELETON_SUMMARY_ROWS = ["last", "next"];
export const SAVINGS_SKELETON_CHIPS = ["all", "a", "b"];
export const SAVINGS_SKELETON_IDEA_ROWS = ["a", "b", "c", "d"];
