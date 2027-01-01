/**
 * What the capture and lists screens say, shared by web and phone. Chips never
 * show an error code or an error colour: an unsorted note is just unsorted.
 */
export const CHIP_COPY = {
  sorting: "Sorting…",
  stillSorting: "Still sorting",
  unsorted: "Unsorted",
  chooseList: "Unsorted · choose a list",
  trySortingAgain: "Try sorting again",
  /** The daily limit on automatic sorting is spent; the note stays put and sorts once the limit resets (UTC midnight). */
  dailyLimitReached: "Daily limit reached, try again later",
  suggestion: (listName: string) => `${listName}?`,
  confirmSuggestion: (listName: string) => `Move to ${listName}`,
  /** A note still on the phone: saved there, and sent when there's signal. */
  savedOnPhone: "Saved on this phone, will sync",
} as const;

export const CAPTURE_COPY = {
  heading: "Capture",
  fieldLabel: "What's on your mind?",
  placeholder: "Jot it down…",
  nearLimit: (left: string) => `${left} characters left.`,
  pasteTruncated: (max: string) => `Only the first ${max} characters fit, so the rest of that paste was left out.`,
  save: "Save",
  saving: "Saving…",
  saved: "Saved.",
  saveFailed: "Couldn't save. Your note is still in the box, so press Save to try again.",
  counter: (used: string, max: string) => `${used} / ${max}`,
  recentHeading: "Just captured",
  recentEmpty: "Notes you save show up here.",
  recentLoadFailed: "Couldn't load your recent notes.",
  loadingRecent: "Loading your recent notes…",
} as const;

export const SORT_ANNOUNCE_COPY = {
  filedIn: (listName: string) => `Filed in ${listName}.`,
  leftUnsorted: "Left in Unsorted.",
} as const;

export const ENTRY_COPY = {
  moveMenuLabel: (chipLabel: string) => `${chipLabel}: move to another list`,
  moveFailed: "Couldn't move it. Try again.",
  /** An Unsorted note's one-tap buttons on the phone: each files it in that list. */
  quickPickLabel: (listName: string) => `Move to ${listName}`,
  quickPickGroup: "Move to a list",
  moved: (listName: string) => `Moved to ${listName}.`,
  delete: "Delete…",
  deleteTitle: "Delete this note?",
  deleteBody: "It's gone for good once you delete it.",
  deleteConfirm: "Delete",
  deleteFailed: "Couldn't delete it. Try again.",
  deleted: "Deleted.",
  retryFailed: "Couldn't start sorting it again. Try again.",
  doneLabel: (text: string) => `Done: ${text}`,
  doneFailed: "Couldn't update it. Try again.",
  addTag: "+ Tag",
  tagMenuLabel: "Choose what this is",
  noTag: "None",
  tagFailed: "Couldn't change the tag. Try again.",
  /** The phone's move sheet, opened from the chip. */
  moveSheetTitle: "Move to…",
  /** The phone's delete: from a swipe or the move sheet, with Undo instead of a confirm. */
  deleteNow: "Delete",
  undo: "Undo",
  undoDeleteHint: "Puts the note back",
  /** Names of a row's screen-reader actions on the phone, so a swipe is never the only way. */
  moveAction: "Move",
  doneAction: "Mark done",
  notDoneAction: "Mark not done",
  swipeDeleteLabel: "Delete note",
  showMore: "Show more",
  showLess: "Show less",
} as const;

export const LISTS_COPY = {
  heading: "Lists",
  /** Read after a tab's count by screen readers: "Groceries 4 open". */
  openCountContext: "open",
  tabsLabel: "Your lists",
  /** A list tab's screen-reader name on the phone: "Groceries, 4 open". */
  tabA11yLabel: (name: string, openCount: string) => `${name}, ${openCount} open`,
  searchLabel: "Search all lists",
  clearSearch: "Clear search",
  loading: "Loading your lists…",
  loadingNotes: "Loading notes…",
  loadFailed: "Couldn't load your lists.",
  notesLoadFailed: "Couldn't load these notes.",
  staleLists: "Couldn't refresh your lists. Showing what loaded before.",
  staleNotes: "Couldn't refresh these notes. Showing what loaded before.",
  tryAgain: "Try again",
  emptyHeading: "Nothing here yet",
  emptyBody: "Jot something on Capture and I'll file it here.",
  emptyAction: "Capture",
  allSortedHeading: "All sorted",
  allSortedBody: "Every note has found its list.",
  allDoneHeading: "All done",
  allDoneBody: "Everything on this list is ticked off.",
  noResults: (q: string) => `No notes match "${q}".`,
  resultsHeading: "Results",
  showDone: "Show done",
  hideDone: "Hide done",
  doneHeading: "Done",
  noneDone: "Nothing done yet.",
  /** A widget asked for a list by name and no list has it. */
  listNotFound: "Couldn't find that list.",
} as const;
