/** The longest name the server accepts, as the website's field allows. */
export const SPENDING_CATEGORY_NAME_MAX_LENGTH = 100;
export const SPENDING_CATEGORY_SKELETON_ROWS = ["a", "b", "c", "d", "e", "f"];
export const SPENDING_CATEGORY_SKELETON_LABEL_HEIGHT = 14;
export const SPENDING_CATEGORY_SKELETON_NAME_HEIGHT = 20;
export const SPENDING_CATEGORY_SKELETON_RENAME_WIDTH = 88;
export const SPENDING_CATEGORY_SKELETON_ARCHIVE_WIDTH = 96;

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
  restoreConflict: "You already have a category with that name. Rename one of them, then restore this one.",
  archiveConflict: "Built-in categories can't be archived. Pull down to refresh.",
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
