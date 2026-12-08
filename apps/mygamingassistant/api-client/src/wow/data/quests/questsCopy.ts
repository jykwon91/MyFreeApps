/** The quest list's wording, shared by the website and the phone app. */
export const QUESTS_COPY = {
  searchLabel: "Search quests",
  searchPlaceholder: "Quest name...",
  loadError: "Couldn't load the quest list.",
  empty: "No quests match these filters.",
  newInForever: "New in Forever",
  seenInGame: "Seen in game",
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

/** The quest page's wording (also the dungeon page's opened quest), shared by the website and the phone app. */
export const QUEST_PAGE_COPY = {
  given: "Given by",
  noGiver: "Who gives this quest isn't in our data.",
  itemStartsQuest: "(an item that starts the quest)",
  insideDungeon: "Inside the dungeon",
  sharing: "Sharing",
  chain: "Quest chain",
  objectives: "Objectives",
  rewards: "Rewards",
  handIn: "Hand in to",
  chooseOne: "Choose one of",
  alsoGet: "You also get",
  youGet: "You get",
  bothFactions: "Both factions",
  inGameFiles: "(in the Forever game files)",
  viewDungeon: "View on the Dungeons page",
  notFoundTitle: "Quest not found",
  notFoundMessage: "This quest isn't in our data yet. It may be a new Forever quest we haven't indexed.",
} as const;
