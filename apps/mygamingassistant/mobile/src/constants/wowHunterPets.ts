import { RETRY_MESSAGES } from "./retry";

/** The family field's value for no family: no family's slug is empty. */
export const EVERY_FAMILY_VALUE = "";
export const PETS_TEST_ID = "wow-hunter-pets";

/** The Hunter pets screen's three lists, in the switch's order. */
export const PETS_VIEWS = ["families", "abilities", "beasts"] as const;
/** The route parameter that says which list is showing. */
export const PETS_VIEW_PARAM = "view";

/** The phone's own words for Hunter pets; those the website says too are in the shared copy. */
export const PET_MESSAGES = {
  viewLabel: "Show",
  views: { families: "Families", abilities: "Abilities", beasts: "Beasts" },
  picked: "Picked",
  notEveryFamilyLearns: (names: readonly string[]) => `Not every family learns: ${names.join(", ")}`,
  learnedByEvery: "Learned by every family",
  rankLine: (rank: number, level: number) => `Rank ${rank} · pet level ${level}`,
  clearSearchAndFamily: "Clear search and family",
  clearSearch: "Clear search",
  clearFamily: "Clear family",
  ...RETRY_MESSAGES,
} as const;

/** The beast filters kept in the sheet. */
export const BEAST_FILTER_KIND = { family: "family", sort: "sort" } as const;

export const PET_ICON_SIZE = 32;
export const TAUGHT_ICON_SIZE = 16;
export const ABILITY_CHEVRON_SIZE = 20;
/** Lines of a beast's zones before they're cut short (not at large text sizes). */
export const BEAST_ZONE_LINES = 2;
/** The beast count is read out once the typing has stopped for this long. */
export const BEAST_COUNT_ANNOUNCE_DELAY_MS = 800;
