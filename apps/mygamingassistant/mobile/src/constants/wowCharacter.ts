import { RETRY_MESSAGES } from "./retry";

/** The phone's own words for the character pages; those the website says too are in the shared copy. */
export const CHARACTER_MESSAGES = {
  ...RETRY_MESSAGES,
  selected: "MGA's pages use",
  selectedFailed: "Couldn't check their level just now. Pull down to try again.",
  selectedGone: "Blizzard has no character by this name now.",
  loadingSelected: "Loading their level",
  loadingSheet: "Loading the character",
  lookUpAnother: "Look up another name",
  nowUses: (name: string) => `MGA's pages now use ${name}`,
  pictureFailed: "Couldn't load the picture.",
  guild: (name: string) => `Guild ${name}`,
  statGroup: "Stat group",
  resistance: (school: string, value: string) => `${school} resistance, ${value}`,
  resistances: "Resistances",
} as const;

export const CHARACTER_TEST_IDS = {
  hub: "wow-character-hub",
  selected: "wow-character-selected",
  recent: "wow-character-recent",
  sheet: "wow-character",
  render: "wow-character-render",
  name: "wow-character-name",
  line: "wow-character-line",
  chips: "wow-character-chips",
  use: "wow-character-use",
  stopUsing: "wow-character-stop-using",
  forget: "wow-character-forget",
  player: "wow-character-player",
  forgetRow: "wow-character-forget-row",
  gear: "wow-character-gear",
  slot: "wow-character-slot",
  details: "wow-character-item-details",
  stats: "wow-character-stats",
  summary: "wow-character-summary",
  statTabs: "wow-character-stat-tabs",
  tabLines: "wow-character-tab-lines",
  resistances: "wow-character-resistances",
} as const;

/** The routes of the hub and of one character, inside the WoW stack. */
export const CHARACTER_HUB_ROUTE = "character/index";
export const CHARACTER_SHEET_ROUTE = "character/[slug]";

/** An answer for some other name than the one asked is no answer: it reads as Blizzard's side failing. */
export const CHARACTER_WRONG_ANSWER = { status: 502 } as const;

export const CHARACTER_RENDER_HEIGHT = 260;
/** How long a kept picture is trusted: the max-age the server sends with it (its CHARACTER_CACHE_SECONDS). */
export const CHARACTER_RENDER_FRESH_MS = 5 * 60 * 1000;
/** The picture's backdrop: dark in both themes, as the website draws it. */
export const CHARACTER_RENDER_BACKGROUND = "#0f172a";
export const CHARACTER_RENDER_FOREGROUND = "#cbd5e1";
export const CHARACTER_RENDER_ICON_SIZE = 64;
export const CHARACTER_ITEM_ICON_SIZE = 32;
export const CHARACTER_CHECK_ICON_SIZE = 16;
export const CHARACTER_CHEVRON_SIZE = 20;
/** The narrowest a resistance gets before the five wrap onto a second line. */
export const CHARACTER_RESISTANCE_MIN_WIDTH = 56;

/** What the sheet's skeleton draws. */
export const CHARACTER_SKELETON_CHIPS = 3;
export const CHARACTER_SKELETON_SLOTS = 6;
export const CHARACTER_SKELETON_SUMMARY_ROWS = 7;
export const CHARACTER_SKELETON_TAB_ROWS = 6;
export const CHARACTER_SKELETON_CHIP_WIDTH = 72;
export const CHARACTER_SKELETON_SELECTED_WIDTH = "60%";
