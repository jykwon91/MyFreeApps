import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export { FARM_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
export const FARM_TITLE = FARM_TEXT.title;

export const FARM_TEST_IDS = {
  screen: "wow-farm",
  header: "wow-farm-header",
  player: "wow-farm-player",
  nav: "wow-farm-nav",
  navChip: "wow-farm-nav-chip",
  material: "wow-farm-material",
  verdict: "wow-farm-verdict",
  craft: "wow-farm-craft",
  mob: "wow-farm-mob",
  others: "wow-farm-others",
  notFound: "wow-farm-not-found",
  skeleton: "wow-farm-skeleton",
  skeletonChip: "wow-farm-skeleton-chip",
  skeletonMaterial: "wow-farm-skeleton-material",
  recipeLink: "wow-recipes-farm-link",
} as const;

export const FARM_RECIPE_ICON_SIZE = 40 satisfies GameIconSize;
export const FARM_MATERIAL_ICON_SIZE = 32 satisfies GameIconSize;
export const FARM_CHIP_ICON_SIZE = 24 satisfies GameIconSize;

/** What the loading outline draws: chips in the materials strip, material sections, and rows in each. */
export const FARM_SKELETON = { chips: 4, sections: 3, rows: 3 } as const;

/** A change to "only mobs I can farm" is read out once the taps stop for this long. */
export const FARM_ANNOUNCE_DELAY_MS = 600;

/** The phone's own words for the screen; those the website says too are in the shared copy. */
export const FARM_MESSAGES = {
  loading: "Loading the materials",
  loadError: FARM_TEXT.loadError,
  retry: RETRY_MESSAGES.retry,
  retrying: RETRY_MESSAGES.retrying,
  levelLabel: "Your level",
  jumpHint: "Goes to its section",
  jumpTo: (label: string, method: string) => `${label}, ${method}`,
  goToIngredient: (name: string) => `Go to ${name}`,
  whatGoesIn: "What goes into it",
  mobsNoun: "mobs",
  skinNoun: "places to skin",
  fitsOn: (level: number) => `Showing only the mobs you can farm at level ${level}`,
  fitsOff: "Showing every mob",
  recipeLinkLabel: `${FARM_TEXT.rowLink} ${FARM_TEXT.rowLinkHint}`,
} as const;
