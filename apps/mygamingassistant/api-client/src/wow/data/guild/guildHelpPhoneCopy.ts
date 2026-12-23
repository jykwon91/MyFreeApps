/** The phone's Help each other tab's words that the website doesn't say (what the website's words are is in `guildHelpConfig` and `guildSimConfig`). */
export const GUILD_HELP_PHONE_COPY = {
  loading: "Loading what the guild can make for each other",
  typeLabel: "Match type",
  filtersButton: (count: number) => (count === 0 ? "Filters" : `Filters (${count})`),
  filtersHint: "Opens the score, level and member filters",
  /** The line above the cards naming what is set, so it is seen after the filters are folded away. */
  filtersSummary: (parts: readonly string[]) => parts.join(" · "),
  madeBySummary: (name: string) => `Made by ${name}`,
  forSummary: (name: string) => `Help for ${name}`,
  levelChipHint: "Shows only matches for members at the level cap",
  rankedSummary: "How this is ranked",
  clearFilters: "Clear filters",
  /** Names the filter that hides every card, so an empty list says why. */
  noneForLevel: "No matches for level 60 members with the current filters.",
  noneForMember: (name: string) => `No matches for ${name} with the current filters.`,
  resultsCount: (count: number) => `${count} help ${count === 1 ? "opportunity" : "opportunities"}`,
  noResults: "No help opportunities",
  /** A read held back after a 429, with the wait in words ("42 seconds"). */
  held: (wait: string) => `Lots of requests from your network right now. Trying again in ${wait}.`,
  heldAnnouncement: "Lots of requests from your network right now. The guild's gear will load again shortly.",
  heldRetry: "Waiting before trying again",
  itemsProblem: "Couldn't load the item and gear data the ranking needs.",
  craftingProblem: "Couldn't load the recipes the ranking needs.",
  refreshProblem: "Couldn't refresh the guild's gear and recipes. What shows is from the last load.",
  details: "Details",
  hideDetails: "Hide details",
  secondBest: (name: string) => `2nd best: ${name}`,
  hideSecondBest: (name: string) => `Hide 2nd best: ${name}`,
  recipeLabel: "Recipe",
  cardLabel: (member: string, slot: string, kind: string) => `${member}, ${slot}, ${kind}`,
  noPrice: "No auction price",
} as const;
