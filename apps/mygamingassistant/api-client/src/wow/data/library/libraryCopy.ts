/** The library page's wording, shared by the website and the phone app. */
export const LIBRARY_NOTE = {
  summary: "Where this list comes from",
  filesBefore: "The books and the library cards are read from the WoW Forever game files",
  filesAfter:
    ": every item whose description ends “… addition to any library's collection.” Forever kept all of these books while it removed most other items from the same set.",
  seenBefore: "The reward quest is the one our copy of WoW Forever has been sent",
  seenAfter: ", with the rewards the server offered and the day it was seen.",
  unknown:
    "Where each book is found, who takes them and how many books a reward needs are decided by the game's servers, not the game files, so they show as “Not known yet” until someone confirms them.",
} as const;

export const LIBRARY_REWARDS_COPY = {
  heading: "Turning books in",
  whoTakes: "Who takes the books",
  booksNeeded: "Books for a reward",
  chooseOne: "Choose one:",
  alsoGet: "You also get:",
  level: (level: number): string => `Level ${level}`,
} as const;

/** "1 book" / "12 books". */
export function bookCountText(shown: number): string {
  return shown === 1 ? "1 book" : `${shown} books`;
}

export const LIBRARY_LIST_COPY = {
  heading: "Books",
  count: (shown: number, found: number, total: number): string => `${bookCountText(shown)} · ${found} of ${total} found`,
  clear: "Clear found",
  cleared: (count: number): string => `Cleared ${count} found`,
  resetFilters: "Reset filters",
} as const;
