import { RECIPE_PROFESSION_LABELS, RECIPE_PROFESSIONS, RECIPES_PAGE_PATH, RECIPES_TEXT } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { ITEMS_LIST_WINDOW } from "./wowItems";

export { RECIPES_PAGE_PATH };
export const RECIPES_TITLE = "Recipes";

export const RECIPES_TEST_ID = "wow-recipes";
export const RECIPES_TEST_IDS = {
  search: "wow-recipes-search",
  professions: "wow-recipes-professions",
  category: "wow-recipes-category",
  faction: "wow-recipes-faction",
  count: "wow-recipes-count",
  prompt: "wow-recipes-prompt",
  row: "wow-recipes-row",
  skeletonRow: "wow-recipes-skeleton-row",
  learnSummary: "wow-recipes-learn-summary",
  reagents: "wow-recipes-reagents",
  detail: "wow-recipes-detail",
  craftCost: "wow-recipes-craft-cost",
  skillColors: "wow-recipes-skill-colors",
  trainers: "wow-recipes-trainers",
} as const;

/** A few hundred rows, each with a handful of icons: the list keeps the Items list's short window of mounted rows. */
export const RECIPES_LIST_WINDOW = ITEMS_LIST_WINDOW;
/** Rows a loading outline draws when the route already has a search or filter. */
export const RECIPES_SKELETON_ROWS = 6;
export const RECIPE_ICON_SIZE = 40;
export const RECIPE_REAGENT_ICON_SIZE = 24;
export const RECIPE_PROFESSION_ICON_SIZE = 24;

/** The profession filter's "every profession" chip. */
export const RECIPE_ALL_ID = "all";

/** The phone's own words for the Recipes screen; those the website says too are in the shared copy. */
export const RECIPES_MESSAGES = {
  loading: "Loading recipes",
  loadError: RECIPES_TEXT.loadError,
  searchLabel: RECIPES_TEXT.searchLabel,
  searchPlaceholder: RECIPES_TEXT.searchPlaceholder,
  professionLegend: RECIPES_TEXT.professionLabel,
  all: RECIPES_TEXT.allProfessions,
  makesFilter: RECIPES_TEXT.makesLabel,
  anything: RECIPES_TEXT.anything,
  prompt: RECIPES_TEXT.prompt,
  noMatch: RECIPES_TEXT.noMatch,
  noun: "recipes",
  uses: RECIPES_TEXT.uses,
  openHint: "Shows what it makes, the cost and where to learn it",
  materials: "Materials",
  materialsForOne: (made: number) => (made > 1 ? `Materials for one craft (makes ${made})` : "Materials for one craft"),
  withoutPrices: "showing the recipes without prices",
  notCounted: (names: string) => `Not counted, no auction price: ${names}`,
  buyOne: (price: string) => `Buy one at the auction house: ${price}`,
  questLevel: (level: number) => `Level ${level} quest`,
  fishIn: "Fish for it in",
  noMaterials: "No materials listed.",
  specOnly: (spec: string) => `${spec} only`,
  sourceUnknown: "Source unknown",
  professionLabels: RECIPE_PROFESSION_LABELS,
  professions: RECIPE_PROFESSIONS,
} as const;
