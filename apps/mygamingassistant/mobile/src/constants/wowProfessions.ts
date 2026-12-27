import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import { GET_STARTED_TITLE, MAKE_ABOUT_NOTE, SECONDARY_INTRO } from "@mygamingassistant/api-client/wow/data/professions/professionCopy";
import { PROFESSIONS_DATA_STATUS } from "@mygamingassistant/api-client/wow/data/professions/professionsStatus";
import { MINE_GROUP_LABEL } from "@mygamingassistant/api-client/wow/lib/professions/pickerGroups";
import { ROW_STATE } from "@mygamingassistant/api-client/wow/types/craftRowState";

export { ROW_STATE };
export type { RowState } from "@mygamingassistant/api-client/wow/types/craftRowState";

export const PROFESSIONS_PAGE_PATH = "/wow-forever/professions";
export const PROFESSIONS_TITLE = "Professions";

export const PROFESSIONS_TEST_ID = "wow-professions";
export const PROFESSIONS_TEST_IDS = {
  picker: "wow-professions-picker",
  start: "wow-professions-start",
  trainers: "wow-professions-trainers",
  steps: "wow-professions-steps",
  route: "wow-professions-route",
  skill: "wow-professions-skill",
  status: "wow-professions-status",
  cost: "wow-professions-cost",
  modes: "wow-professions-modes",
  profit: "wow-professions-profit",
  profitNet: "wow-professions-profit-net",
  prices: "wow-professions-prices",
  pricesSkeleton: "wow-professions-prices-skeleton",
  priceField: "wow-professions-price-field",
  priceReset: "wow-professions-price-reset",
  formulas: "wow-professions-formulas",
  slots: "wow-professions-slots",
  specs: "wow-professions-specs",
  row: "wow-professions-row",
  current: "wow-professions-current",
  rank: "wow-professions-rank",
  options: "wow-professions-options",
  forever: "wow-professions-forever",
  shopping: "wow-professions-shopping",
  shoppingScope: "wow-professions-shopping-scope",
  shoppingCopy: "wow-professions-shopping-copy",
  shoppingTotal: "wow-professions-shopping-total",
  shoppingSkeleton: "wow-professions-shopping-skeleton",
  material: "wow-professions-material",
  materialSources: "wow-professions-material-sources",
  loot: "wow-professions-loot",
  vendors: "wow-professions-vendors",
  transmutes: "wow-professions-transmutes",
  camp: "wow-professions-camp",
  campObject: "wow-professions-camp-object",
  specDecision: "wow-professions-spec-decision",
  specChoice: "wow-professions-spec",
  vendorGroup: "wow-professions-vendor-group",
  vendorOffer: "wow-professions-vendor-offer",
  vendorsSkeleton: "wow-professions-vendors-skeleton",
  buyLine: "wow-professions-buy-line",
  learnLine: "wow-professions-learn-line",
  lootRule: "wow-professions-loot-rule",
  skeleton: "wow-professions-skeleton",
  error: "wow-professions-error",
} as const;

export const PROFESSION_ICON_SIZE = 24;
/** Vendor cards the route's loading outline draws. */
export const VENDORS_SKELETON_CARDS = 3;
/** The longest a price can be typed ("99999g 99s 99c" is 14): a count of "used / max" shows under each field. */
export const PRICE_FIELD_MAX_LENGTH = 16;
export const PROFESSION_CHIP_ICON_SIZE = 16;
/** Rows the route's loading outline draws. */
export const PROFESSIONS_SKELETON_ROWS = 4;

/** The phone's own words for the Professions screen; the website's shared words stay in the shared data. */
export const PROFESSIONS_MESSAGES = {
  subtitle: `${PROFESSIONS_DATA_STATUS.summary} · checked ${PROFESSIONS_DATA_STATUS.checkedOn}`,
  loadingRoute: "Loading the leveling route",
  routeFailed: (label: string) => `The ${label} leveling route didn't load.`,
  retry: "Retry",
  pickerLabel: (group: string, profession: string) => `${group === MINE_GROUP_LABEL ? "Your" : group} professions: ${profession}`,
  routeChoice: "Route",
  priceUndoHint: "Puts your own prices back",
  makes: (count: number) => `Makes ${count}`,
  priceCounter: (used: number) => `${used} / ${PRICE_FIELD_MAX_LENGTH}`,
  pricesActionLabel: (summary: string) => `Prices, ${summary}`,
  expectedCost: (text: string) => `Expected cost: ${text}`,
  worksWith: (name: string) => `Works well with ${name}. `,
  retrying: "Retrying…",
  withoutPrices: "showing routes without prices",
  skillLabel: "Your skill",
  skillHint: "Open your profession window in the game to see it.",
  skillEmpty: "Type your skill and the route points at your row.",
  specLegend: "Your specialization",
  specNotChosen: "Not chosen yet",
  youAreHere: "You are here",
  alsoInTowns: "Also in towns:",
  trainersFrom: "Trainer locations:",
  getStarted: GET_STARTED_TITLE,
  getStartedIntro: (label: string) => `Find a ${label} trainer — the recipes below unlock as your skill goes up.`,
  secondaryIntro: SECONDARY_INTRO,
  route: "Leveling route",
  forever: "What's different in Forever",
  learn: "Learn",
  mostOfRoute: "Most of this route:",
  makeAboutNote: MAKE_ABOUT_NOTE,
  vendorsSourceNote: "Vendors, spots and prices:",
  materialsSourceNote: "Tap a material to see where to buy or farm it. Its places are Classic data:",
  sourceUnknown: "Source unknown",
  makeAbout: "Make about",
  materialsInAll: "Materials in all",
  eachCraftTakes: "Each craft takes",
  toolMake: "Tool — make one, keep it in your bags.",
  needsTool: (name: string) => `Needs a ${name} in your bags.`,
  milestone: "Milestone",
  stuck: "Stuck? ",
  headsUp: "Heads up: ",
  shoppingActionLabel: (summary: string) => `${SHOPPING_TEXT.title}, ${summary}`,
  shoppingCopied: "Shopping list copied.",
  shoppingCopyFailed: "Couldn't copy the shopping list.",
  copying: "Copying…",
  materialActionLabel: (line: string, summary: string) => `${line}, ${summary}`,
  whereToGet: (name: string) => `Where to get ${name}`,
  levelLabel: "Your character's level",
  levelHint: (cap: number) => `Your character's level, 1 to ${cap}: not your skill. It ranks the mobs you can farm first.`,
} as const;

export const SKILL_COLOR_LABEL = { orange: "Orange", yellow: "Yellow", green: "Green", grey: "Gray" } as const;
/** The recipe difficulty colours as the game draws them; fixed, not theme colours. */
export const SKILL_COLOR_SWATCH = { orange: "#f97316", yellow: "#facc15", green: "#22c55e", grey: "#9ca3af" } as const;

export const DONE_ROW_OPACITY = 0.6;
