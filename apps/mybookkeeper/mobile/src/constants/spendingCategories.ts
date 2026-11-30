import type { WriteResult } from "../types/WriteResult";

/** The longest name the server accepts, as the website's field allows. */
export const SPENDING_CATEGORY_NAME_MAX_LENGTH = 100;
export const SPENDING_CATEGORY_SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"];

/** The `useWrite` outcomes this feature branches on, named so none is compared as a bare string. */
export const CATEGORY_WRITE_RESULT = {
  done: "done",
  busy: "busy",
  cancelled: "cancelled",
} as const satisfies Record<string, WriteResult>;

export const SPENDING_CATEGORY_MESSAGES = {
  pageTitle: "Spending categories",
  intro: "Categories for personal spending, separate from your rental and business tax categories.",
  loadingList: "Loading your spending categories",
  couldntLoadList: "I couldn't load your spending categories.",
  tryAgainOffer: "Want me to try again?",
  tryAgain: "Try again",
  noneHeading: "You don't have any spending categories yet.",
  noneBody: "Add one above and I'll keep it here.",
  noneViewOnlyBody: "Someone with edit access can add them.",
  addLabel: "New category name",
  addPlaceholder: "e.g. Home improvement",
  add: "Add category",
  adding: "Adding…",
  rename: "Rename",
  renameLabel: "Category name",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  archive: "Archive",
  archiving: "Archiving…",
  restore: "Restore",
  restoring: "Restoring…",
  builtIn: "Built-in",
  archived: "Archived",
  added: "Category added.",
  renamed: "Category renamed.",
  archivedDone: "Category archived.",
  restored: "Category restored.",
} as const;

export function renameCategoryLabel(name: string): string {
  return `${SPENDING_CATEGORY_MESSAGES.rename} ${name}`;
}

export function archiveCategoryLabel(name: string): string {
  return `${SPENDING_CATEGORY_MESSAGES.archive} ${name}`;
}

export function restoreCategoryLabel(name: string): string {
  return `${SPENDING_CATEGORY_MESSAGES.restore} ${name}`;
}
