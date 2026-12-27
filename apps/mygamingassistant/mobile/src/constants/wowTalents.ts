import { formatPoints } from "@mygamingassistant/api-client/wow/lib/talents/formatPoints";
import { RETRY_MESSAGES } from "./retry";

export const TALENTS_TITLE = "Talent calculator";

/** The phone's own words for the talent calculator; those the website says too are in `talentsCopy`. */
export const TALENT_MESSAGES = {
  loading: "Loading the talent trees",
  treeGroup: "Talent tree",
  levelLabel: "Level",
  levelDown: "Level down",
  levelUp: "Level up",
  pointsSpent: (spent: number, available: number) => `${spent} of ${available} points spent`,
  minLevelNote: (minLevel: number) => `These points need level ${minLevel} or higher.`,
  levelAnnouncement: (level: number, available: number) => `Level ${level}, ${formatPoints(available)}.`,
  treeHeading: (name: string, points: number) => `${name} tree, ${formatPoints(points)}`,
  barHint: "Tap a talent to add a point. Long-press or use − to take one out.",
  pointsLeft: (left: number) => `${formatPoints(left)} left`,
  noPointsLeft: (level: number) => `No points left at level ${level}. Raise your level to spend more.`,
  allSpent: (total: number) => `All ${total} points spent.`,
  rank: (rank: number, max: number) => `Rank ${rank} of ${max}`,
  rankLine: (rank: number, max: number, left: number) => `Rank ${rank} of ${max} · ${formatPoints(left)} left`,
  addPoint: "Add a point",
  removePoint: "Remove a point",
  addPointTo: (name: string) => `Add a point to ${name}`,
  removePointFrom: (name: string) => `Remove a point from ${name}`,
  whatItDoes: "What it does",
  aboutTitle: "Where this comes from",
  copyLink: "Copy link",
  copyingLink: "Copying…",
  copyLinkFailed: "Couldn't copy the link.",
  reset: "Reset",
  resetTitle: (className: string) => `Reset your ${className} build?`,
  resetBody: (spent: number) => `This takes back ${spent === 1 ? "your point" : `all ${spent} points`}. You can undo it right after.`,
  keepBuild: "Keep build",
  buildRestored: "Build restored.",
  undo: "Undo",
  undoHint: "Puts the build, level and spend order back",
  orderSummary: (count: number) => `${count} ${count === 1 ? "point" : "points"}`,
  orderToggle: (count: number) => `Spend order, ${count} ${count === 1 ? "point" : "points"}`,
  orderRow: (level: number, tree: string, talent: string) => `Level ${level}, ${tree}, ${talent}`,
  levelPrefix: (level: number) => `Level ${level}`,
  ...RETRY_MESSAGES,
} as const;

export const TALENTS_TEST_IDS = {
  classes: "wow-talents-classes",
  screen: "wow-talents",
  calculator: "talent-calculator",
  brokenLink: "talent-broken-link",
  level: "talent-level",
  minLevelNote: "talent-min-level-note",
  pointsSpent: "talent-points-spent",
  tabs: "talent-tabs",
  treeHeading: "talent-tree-heading",
  tierLine: "talent-tier-line",
  tree: "talent-tree",
  grid: "talent-grid",
  cell: "talent-cell",
  bar: "talent-bar",
  barScroll: "talent-bar-scroll",
  about: "talent-about",
  rankSheet: "talent-rank-sheet",
  shareBar: "talent-share-bar",
  copyLink: "talent-copy-link",
  reset: "talent-reset",
  order: "talent-order-list",
  orderRow: "talent-order-row",
  orderUndo: "talent-order-undo",
} as const;

/** The phone-only `?tree=` (0 to 2): the tree the tabs are on, so a process restart reopens it. */
export const TALENT_TREE_PARAM = "tree";
/** A spend-order row's icon. */
export const TALENT_ORDER_ICON_SIZE = 24;
/** From this window width (tablets, landscape) the three trees sit side by side, which leaves no tabs. */
export const TALENT_WIDE_MIN_WIDTH = 848;
/** What a point's announcement waits for: ten taps in a row say the last one. */
export const TALENT_ANNOUNCE_DELAY_MS = 400;
/** The picked talent's icon in the bar. */
export const TALENT_BAR_ICON_SIZE = 32;
/** The most of the screen's height the pinned bar takes; past it the bar scrolls, so large text can't leave no room for the grid. */
export const TALENT_BAR_MAX_HEIGHT_FRACTION = 0.35;
/** The picked talent's icon in its sheet. */
export const TALENT_SHEET_ICON_SIZE = 32;
/** A cell's icon: the cell is 52 wide, less its border. */
export const TALENT_ICON_SIZE = 48;
