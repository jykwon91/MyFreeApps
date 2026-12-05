import { DOWNRANK_LOW_LEVEL_DOUBT } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import { RETRY_MESSAGES } from "./retry";

/** The phone's own words for the Downrank calculator; those the website says too are in the shared copy. */
export const DOWNRANK_MESSAGES = {
  ...RETRY_MESSAGES,
  moreOptions: "More options",
  /** The unconfirmed rule inside "How it's worked out", where the switch it speaks of isn't on screen. */
  lowLevelInSheet: `${DOWNRANK_LOW_LEVEL_DOUBT} To see the numbers without it, switch the penalty off under More options.`,
} as const;

export const DOWNRANK_TEST_IDS = {
  screen: "wow-downrank",
  inputs: "downrank-inputs",
  suggestions: "downrank-suggestions",
  heading: "downrank-heading",
  card: "downrank-card",
  hintLine: "downrank-hint-line",
  detailLine: "downrank-detail-line",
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
/** The macro hint wraps to two lines on a phone. */
export const DOWNRANK_SKELETON_HINT_WIDTHS = ["100%", "70%"] as const;
/** Base, Cast and From your bonus. */
export const DOWNRANK_SKELETON_DETAIL_WIDTHS = ["65%", "35%", "70%"] as const;
