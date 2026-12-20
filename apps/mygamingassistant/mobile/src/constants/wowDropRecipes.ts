import { DROP_RECIPES_PATH, DROP_RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/dropRecipes/dropRecipesConfig";
import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { RETRY_MESSAGES } from "./retry";

export { DROP_RECIPES_PATH };
export const DROP_RECIPES_TITLE = DROP_RECIPES_TEXT.title;

export const DROP_RECIPES_TEST_ID = "wow-drop-recipes";
/** The screen's pieces, which its loading outline draws under the same names. */
export const DROP_RECIPES_TEST_IDS = {
  known: "wow-drop-recipes-known",
  profession: "wow-drop-recipes-profession",
  sort: "wow-drop-recipes-sort",
  filterBar: "wow-drop-recipes-filter-bar",
  filters: "wow-drop-recipes-filters",
  count: "wow-drop-recipes-count",
  card: "wow-drop-recipes-card",
  summary: "wow-drop-recipes-summary",
  knownChip: "wow-drop-recipes-known-chip",
  source: "wow-drop-recipes-source",
  where: "wow-drop-recipes-where",
  random: "wow-drop-recipes-random",
  trade: "wow-drop-recipes-trade",
} as const;

export const DROP_RECIPE_ICON_SIZE = 40;
export const DROP_RECIPE_ITEM_ICON_SIZE = 24;
/** The icon beside a profession in the sheet of choices. */
export const DROP_RECIPE_OPTION_ICON_SIZE = 24;
export const DROP_RECIPE_CHEVRON_SIZE = 20;
/** Cards a loading outline draws. */
export const DROP_RECIPES_SKELETON_CARDS = 6;
/** The count is read out once the changes have stopped for this long. */
export const DROP_RECIPES_COUNT_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the Drop-only recipes screen; those the website says too are in the shared copy. */
export const DROP_RECIPES_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading drop-only recipes",
  loadError: DROP_RECIPES_TEXT.loadError,
  profession: DROP_RECIPES_TEXT.professionLabel,
  sort: DROP_RECIPES_TEXT.sortLabel,
  faction: "Your faction",
  source: DROP_RECIPES_TEXT.sourceLabel,
  trade: DROP_RECIPES_TEXT.tradeLabel,
  pickCharacter: "Pick a character, and the recipes they already know are marked here.",
  pickCharacterLink: "Pick a character",
  /** What the open/close control of a card reads, before its skill, kinds of place and best spot. */
  openCard: (name: string): string => `${name}, where it drops`,
  knownCard: (name: string): string => `${name}, already known, where it drops`,
  /** The website crosses known recipes out; the phone marks them "Known", so its two lines that say so are its own. */
  knownReady: (who: string, profession: string, skill: number, maxSkill: number): string =>
    `Marked Known: what ${who} knows (${profession} ${skill} / ${maxSkill}).`,
  knownNotLearned: (who: string, profession: string): string => `${who} hasn't learned ${profession}, so no recipe is marked Known.`,
  where: "Where it drops",
  recipeItem: DROP_RECIPES_TEXT.formula,
  /** The Classic note, with the line on vendors in the phone's words (the profession guide isn't in the app yet). */
  aboutTitle: "Where this list comes from",
  vendorNote: "Some of the best recipes come from reputation vendors instead, so they aren't here.",
} as const;

/** The About row's paragraphs: the website's words, with the source tag first. */
export function dropRecipesNoteParagraphs() {
  return [[CLASSIC_TAG, ` ${DROP_RECIPES_TEXT.classicNote}`], [DROP_RECIPES_MESSAGES.vendorNote]] as const;
}
