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

/** "Where this list comes from": the paragraphs, split where a provenance badge goes. */
export const QUESTS_NOTE = {
  summary: "Where this list comes from",
  clientBefore: "Every quest the Forever client knows",
  clientAfter: ", with its level, side and zone. Names, levels and zones are Classic data",
  seenBefore: " until a quest has been met in our copy of WoW Forever, which then uses its own title, level and rewards, marked",
  seenAfter: ". “Seen in game” shows only those.",
} as const;
