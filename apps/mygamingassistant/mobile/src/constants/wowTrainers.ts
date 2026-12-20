import { TRAINERS_COPY, TRAINERS_PATH } from "@mygamingassistant/api-client/wow/data/trainers/trainersConfig";
import { RETRY_MESSAGES } from "./retry";
import { TRAINER_LINE_TEST_ID } from "./wowRank";

export { TRAINERS_PATH };
export const TRAINERS_TITLE = "Trainers";

export const TRAINERS_TEST_ID = "wow-trainers";
export const TRAINER_TEST_ID = "wow-trainer";
/** The screens' pieces, which the loading outline draws under the same names. */
export const TRAINER_TEST_IDS = {
  controls: "wow-trainer-controls",
  unlocks: "wow-trainer-unlocks",
  level: "wow-trainer-level",
  ranks: "wow-trainer-ranks",
  rank: "wow-trainer-rank",
  where: "wow-trainer-where",
  npc: TRAINER_LINE_TEST_ID,
  notFound: "wow-trainer-not-found",
  link: "wow-trainer-link",
  note: "wow-trainer-note",
  mine: "wow-trainer-mine",
  rankRecipes: "wow-trainer-rank-recipes",
  recipe: "wow-trainer-recipe",
  recipeStatus: "wow-trainer-recipe-status",
  panel: "wow-trainer-panel",
  panelSkeleton: "wow-trainer-panel-skeleton",
  panelRecipe: "wow-trainer-panel-recipe",
} as const;

export const TRAINER_SUBJECT_ICON_SIZE = 32;
export const TRAINER_UNLOCK_ICON_SIZE = 24;
export const TRAINER_NOTE_ICON_SIZE = 16;
/** The rows a trainer's recipe list draws while it loads. */
export const TRAINER_PANEL_SKELETON_ROWS = 8;
/** The width of the price a loading recipe row holds room for. */
export const TRAINER_PANEL_SKELETON_PRICE_WIDTH = 56;
/** What the loading outline draws: level (or rank) cards, then trainer rows. */
export const TRAINERS_SKELETON = { cards: 4, npcs: 3 } as const;

/** The phone's words for the Trainers screens: the shared ones (the website says the same) and a few that only the phone has. */
export const TRAINERS_MESSAGES = {
  ...RETRY_MESSAGES,
  ...TRAINERS_COPY,
  loading: "Loading trainers",
  unknownSubject: (slug: string): string => `There's no class or profession called "${slug}". Pick one.`,
  levelLabel: (level: number): string => `${TRAINERS_COPY.level} ${level}`,
} as const;

/** Set on the query when a trainer was opened from the page (a history entry of its own), so closing it is Back. */
export const TRAINER_PUSHED_PARAM = "pushed";
/** The value that marks it. */
export const TRAINER_PUSHED_VALUE = "1";
