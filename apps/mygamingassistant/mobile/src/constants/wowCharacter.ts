import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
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
  loadingTalents: "Loading the talents",
  talentTrees: "Talent tree",
  talentSets: "Saved talents",
  talentTreeSelected: (tree: string, points: string) => `${tree}, ${points}`,
  noPointsInTree: "No points in this tree.",
  talentRank: (rank: number, max: number) => `Rank ${rank} of ${max}`,
  talentRowLabel: (name: string, rank: number, max: number) => `${name}, rank ${rank} of ${max}`,
  classicTextLabel: "Changed in Forever. Classic: ",
  professionLabel: (name: string, skill: string, recipes: string) => `${name}, ${skill}, ${recipes}`,
  reputationLabel: (name: string, standing: string, progress: string | null) => [name, standing, progress].filter(Boolean).join(", "),
  reputationGroupLabel: (name: string, factions: string) => `${name}, ${factions}`,
  sectionLabel: (title: string, summary: string) => `${title}, ${summary}`,
  dungeonLabel: (title: string, detail: string, fits: boolean, status: string) => [title, detail, fits ? CHARACTER_COPY.fitsNow.toLowerCase() : null, status].filter(Boolean).join(", "),
  showAll: (count: string) => `Show all ${count}`,
  showingAll: (count: string, noun: string) => `Showing all ${count} ${noun}`,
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
  professions: "wow-character-professions",
  profession: "wow-character-profession",
  recipeGroup: "wow-character-recipe-group",
  reputation: "wow-character-reputation",
  reputationGroup: "wow-character-reputation-group",
  reputationRow: "wow-character-reputation-row",
  talents: "wow-character-talents",
  talentSet: "wow-character-talent-set",
  talentRow: "wow-character-talent-row",
  talentDetails: "wow-character-talent-details",
  dungeons: "wow-character-dungeons",
  dungeonRow: "wow-character-dungeon-row",
  pvp: "wow-character-pvp",
  collections: "wow-character-collections",
  mounts: "wow-character-mounts",
  pets: "wow-character-pets",
} as const;

/** The sections after the stats, in the sheet's order; each has a header showing its summary, and opens to show more. */
export const CHARACTER_SECTION_IDS = ["professions", "reputation", "talents", "dungeons", "pvp", "collections"] as const;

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
/** The dungeons section is open on arrival, so its placeholder shows a few rows under its header. */
export const CHARACTER_SKELETON_DUNGEON_ROWS = 3;
export const CHARACTER_SKELETON_RECIPE_ROWS = 4;
export const CHARACTER_SKELETON_TALENT_ROWS = 4;
/** How many names a list on the sheet (mounts, pets, a colour of recipes) shows before "Show all". */
export const CHARACTER_LIST_PREVIEW = 20;
export const CHARACTER_TONE_DOT_SIZE = 10;
export const CHARACTER_SKELETON_SELECTED_WIDTH = "60%";

/** The one sheet kept on the phone for the selected character, in its own file in the cache folder (out of backups, and rebuilt by the next load). */
export const SAVED_SHEET_FILE = "wow-saved-character.json";
export const SAVED_SHEET_KEY = "mga.wowForever.character.savedSheet";
export const SAVED_SHEET_VERSION = 1;
/**
 * The most the saved entry may take in the file, escaping included: about nine times a real sheet (a level 60
 * character with every section, about 33 KB). A larger one isn't kept, since every save rewrites the whole file.
 */
export const SAVED_SHEET_MAX_CHARS = 300_000;
/** Told when a saved sheet is showing: when it is from, and that it is not the latest. */
export const SAVED_SHEET_MESSAGES = {
  offline: (when: string) => `You're offline, or I can't reach the server. Gear and stats are as of ${when}. Pull down to try again.`,
  refreshing: (when: string) => `Checking for the latest. Gear and stats are as of ${when} until it answers.`,
  cardLine: (line: string, when: string) => `${line} · as of ${when}`,
  pictureNotSaved: "Picture not saved for offline.",
} as const;
