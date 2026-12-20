import { PROFESSIONS_DATA_STATUS } from "@mygamingassistant/api-client/wow/data/professions/professionsStatus";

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
  specs: "wow-professions-specs",
  row: "wow-professions-row",
  current: "wow-professions-current",
  rank: "wow-professions-rank",
  options: "wow-professions-options",
  forever: "wow-professions-forever",
  skeleton: "wow-professions-skeleton",
  error: "wow-professions-error",
} as const;

export const PROFESSION_ICON_SIZE = 24;
export const PROFESSION_CHIP_ICON_SIZE = 16;
/** Rows the route's loading outline draws. */
export const PROFESSIONS_SKELETON_ROWS = 4;

/** The phone's own words for the Professions screen; the website's shared words stay in the shared data. */
export const PROFESSIONS_MESSAGES = {
  subtitle: `${PROFESSIONS_DATA_STATUS.summary} · checked ${PROFESSIONS_DATA_STATUS.checkedOn}`,
  loadingRoute: "Loading the leveling route",
  routeFailed: (label: string) => `The ${label} leveling route didn't load.`,
  retry: "Retry",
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
  getStarted: "Get started: train it first",
  getStartedIntro: (label: string) => `Find a ${label} trainer — the recipes below unlock as your skill goes up.`,
  secondaryIntro: "Nothing shows up in your spellbook, and a fishing pole won't equip, until you've trained the profession.",
  route: "Leveling route",
  forever: "What's different in Forever",
  learn: "Learn",
  mostOfRoute: "Most of this route:",
  makeAboutNote: "\"Make about\" counts the extra crafts while a recipe is yellow or green, when a point isn't certain.",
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
  levelLabel: "Your character's level",
  levelHint: (cap: number) => `Your character's level, 1 to ${cap}: not your skill. It ranks the mobs you can farm first.`,
} as const;

export const SECONDARY_VIEWS = {
  cooking: {
    routeIntro: "Cook each recipe until it turns green, then move to the next row.",
    columns: { materials: "Materials", source: "Recipe from" },
  },
  fishing: {
    routeIntro: "Fish in the zones for your skill. If most casts say \"fish got away\", go back a row.",
    columns: { materials: "Where", source: "Spot" },
  },
} as const;

export const SKILL_COLOR_LABEL = { yellow: "Yellow", green: "Green", grey: "Gray" } as const;
/** The recipe difficulty colours as the game draws them; fixed, not theme colours. */
export const SKILL_COLOR_SWATCH = { yellow: "#facc15", green: "#22c55e", grey: "#9ca3af" } as const;

export const ROW_STATE = { done: "done", current: "current", ahead: "ahead" } as const;
/** Done = below your skill (muted, still readable); current = where you are. */
export type RowState = (typeof ROW_STATE)[keyof typeof ROW_STATE];
export const DONE_ROW_OPACITY = 0.6;
