import { GUILD_LEVEL_BANDS } from "./guildConfig";

const ANY_LEVEL = "Any level";

/** The roster tab's words, shared by the website and the phone: the member search, the filters, the list's counts and notes. */
export const GUILD_ROSTER_COPY = {
  searchLabel: "Find a member",
  nameLabel: "Name",
  searchPlaceholder: "Search members",
  classLabel: "Class",
  anyClass: "Every class",
  classOption: (name: string, count: number) => `${name} (${count})`,
  levelLabel: "Level",
  anyLevel: ANY_LEVEL,
  levelBand: (band: number) => (band === 0 ? ANY_LEVEL : `${band}+`),
  sortLabel: "Sort by",
  reverseLabel: (descending: boolean) => `Sorted ${descending ? "highest first" : "lowest first"}; reverse`,
  professionLabel: "Profession",
  allProfessions: "All",
  listLabel: "Members",
  cardsLabel: "Guild members",
  showing: (shown: number, total: number) => `Showing ${shown} of ${total} members`,
  noMatch: "No members match.",
  clearFilters: "Clear filters",
  rankNote: "Blizzard shares rank numbers, not names. Lower is higher.",
  dataAge: (ago: string) => `Blizzard data from ${ago} · updates when they log out`,
  updatedAgo: (ago: string) => `updated ${ago}`,
} as const;

/** The level filter's choices, each with the words that name it. */
export const GUILD_LEVEL_CHOICES: readonly { value: number; label: string }[] = GUILD_LEVEL_BANDS.map((band) => ({
  value: band,
  label: GUILD_ROSTER_COPY.levelBand(band),
}));

/** What a guild screen says while it waits on Blizzard's roster or can't show it; both apps. */
export const GUILD_NOTICE_COPY = {
  retry: "Try again",
  retrying: "Trying again…",
  check: "Check again",
  checking: "Checking…",
  lookUp: "Look up a character",
  refreshFailed: (updatedAgo: string | null) =>
    `Blizzard didn't answer the last roster update${updatedAgo ? `, so this list is from ${updatedAgo}` : ""}. We'll try again soon.`,
} as const;
