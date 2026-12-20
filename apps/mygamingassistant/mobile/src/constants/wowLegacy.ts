import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { LEGACY_PAGE_PATH as WEBSITE_LEGACY_PATH } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_UNKNOWN } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { formatPoints } from "@mygamingassistant/api-client/wow/lib/talents/formatPoints";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { RETRY_MESSAGES } from "./retry";

export const LEGACY_PAGE_PATH = WEBSITE_LEGACY_PATH satisfies GameFeature["path"];
export const LEGACY_TITLE = "Legacy planner";

export const LEGACY_TEST_IDS = {
  screen: "wow-legacy-planner",
  summary: "wow-legacy-summary",
  spent: "wow-legacy-spent",
  earned: "wow-legacy-earned",
  reset: "wow-legacy-reset",
  brokenLink: "wow-legacy-broken-link",
  tabs: "wow-legacy-tabs",
  tree: "wow-legacy-tree",
  treeHeading: "wow-legacy-tree-heading",
  grid: "wow-legacy-grid",
  node: "wow-legacy-node",
  bar: "wow-legacy-bar",
  barScroll: "wow-legacy-bar-scroll",
  sheet: "wow-legacy-sheet",
  challenges: "wow-legacy-challenges",
  category: "wow-legacy-category",
  challenge: "wow-legacy-challenge",
  rewards: "wow-legacy-rewards",
  reward: "wow-legacy-reward",
  skeletonCategory: "wow-legacy-skeleton-category",
  skeletonReward: "wow-legacy-skeleton-reward",
} as const;

/** A node's icon in its cell (the cell is 52 wide, less its border), in the bar and in the sheet. */
export const LEGACY_NODE_ICON_SIZE = 48;
export const LEGACY_SHEET_ICON_SIZE = 32;
export const LEGACY_CHALLENGE_ICON_SIZE = 24;
export const LEGACY_REWARD_ICON_SIZE = 32;
/**
 * The loading outline's shape, which `wowLegacy.test.tsx` holds equal to the loaded page's: a card per category and per reward, and the
 * first tree's cells as [row, column] on the 4 by 4 grid.
 */
export const LEGACY_SKELETON = {
  categories: 6,
  rewards: 4,
  gridCols: 4,
  gridRows: 4,
  cells: [[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [2, 3]],
} as const;
/** What a point's announcement waits for: ten taps in a row say the last one. */
export const LEGACY_ANNOUNCE_DELAY_MS = 400;

/** The phone's own words for the Legacy planner; those the website says too are in `LEGACY_COPY`. */
export const LEGACY_MESSAGES = {
  loading: "Loading the Legacy planner",
  treeGroup: "Legacy tree",
  treeSpoken: (name: string, spent: number): string => `${name}, ${formatPoints(spent)}`,
  aboutTitle: LEGACY_COPY.note.summary,
  challengesHeading: LEGACY_COPY.challenges.heading,
  challengesIntro: (count: string): string => `${LEGACY_COPY.challenges.introBefore}${count}. Ticks are saved on this phone only.`,
  categoryAction: (name: string, summary: string): string => `${name}, ${summary}`,
  resetPlan: "Reset plan",
  undoHint: "Puts the points back",
  /** The bar's line for a node that takes no points yet. */
  comingLaterRank: "No points can go here yet.",
  rankLine: (rank: number, max: number, left: string): string => `Rank ${rank} of ${max} · ${left}`,
  whatItDoes: "What it does",
  addPointTo: (name: string): string => `Add a point to ${name}`,
  removePointFrom: (name: string): string => `Remove a point from ${name}`,
  refused: (change: "add" | "remove", why: string): string => `Can't ${change === "add" ? "add a point" : "take a point out"}. ${why}`,
  rankOf: (rank: number, max: number): string => `Rank ${rank} of ${max}`,
  ticked: (name: string, done: number, total: number): string => `${name} done. ${done} of ${total} done.`,
  unticked: (name: string, done: number, total: number): string => `${name} not done. ${done} of ${total} done.`,
  tickLabel: (title: string, points: string): string => `${title}, ${points}`,
  ...RETRY_MESSAGES,
} as const;

/** The About row's paragraphs: the website's words, with the source tag between them and what the game files don't say. */
export const LEGACY_NOTE_PARAGRAPHS = [
  [LEGACY_COPY.note.filesBefore, { provenance: PROVENANCE.client }, LEGACY_COPY.note.filesAfter],
  [`${LEGACY_COPY.note.perRank}${LEGACY_UNKNOWN.perRank}`],
  [`${LEGACY_COPY.note.linkRule}${LEGACY_UNKNOWN.linkRule}${LEGACY_COPY.note.linkRuleAfter}`],
  [`${LEGACY_COPY.note.rankEarned}${LEGACY_UNKNOWN.rankEarned}`],
] as const;
