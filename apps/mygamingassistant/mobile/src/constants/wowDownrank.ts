import { RETRY_MESSAGES } from "./retry";

/** The phone's own words for the Downrank calculator; those the website says too are in the shared copy. */
export const DOWNRANK_MESSAGES = {
  ...RETRY_MESSAGES,
  moreOptions: "More options",
} as const;

export const DOWNRANK_TEST_IDS = {
  screen: "wow-downrank",
  inputs: "downrank-inputs",
  suggestions: "downrank-suggestions",
  heading: "downrank-heading",
  card: "downrank-card",
  formula: "downrank-formula",
} as const;

export const DOWNRANK_FAMILY_ICON_SIZE = 32;
export const DOWNRANK_CHIP_ICON_SIZE = 14;
export const DOWNRANK_CHEVRON_SIZE = 20;
/** How long the suggestions must stay put before they're read out: longer than the pause between two digits. */
export const DOWNRANK_ANNOUNCE_DELAY_MS = 800;
/** What the loading outline draws. */
export const DOWNRANK_SKELETON_PICKERS = 2;
export const DOWNRANK_SKELETON_NUMBERS = 2;
export const DOWNRANK_SKELETON_PICKS = 2;
export const DOWNRANK_SKELETON_CARDS = 3;
export const DOWNRANK_SKELETON_FIGURES = 4;
