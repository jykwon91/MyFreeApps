/** The quest list's wording, shared by the website and the phone app. */
export const QUESTS_COPY = {
  searchLabel: "Search quests",
  searchPlaceholder: "Quest name...",
  loadError: "Couldn't load the quest list.",
  empty: "No quests match these filters.",
  /** "1,204 quests", or "40 of 1,204 quests" once a filter narrows the list. */
  count: (shown: number, total: number): string =>
    shown === total ? `${total.toLocaleString()} quests` : `${shown.toLocaleString()} of ${total.toLocaleString()} quests`,
  unnamedNote: (count: number): string =>
    `${count.toLocaleString()} more quests are in the Forever game files without a name yet. A quest gets its name here once it's been seen in game.`,
} as const;
