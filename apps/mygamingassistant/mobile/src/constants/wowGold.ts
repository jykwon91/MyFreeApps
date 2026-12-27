import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { FARMS_SHOWN } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { RETRY_MESSAGES } from "./retry";

export const GOLD_PAGE_PATH = "/wow-forever/gold" satisfies GameFeature["path"];
export const GOLD_TITLE = GOLD_COPY.title;

export const GOLD_TEST_ID = "wow-gold";
export const GOLD_TEST_IDS = {
  settings: "wow-gold-settings",
  planMore: "wow-gold-plan-more",
  tip: "wow-gold-tip",
  farm: "wow-gold-farm",
  farmCard: "wow-gold-farm-card",
  farmRate: "wow-gold-farm-rate",
  farmLine: "wow-gold-farm-line",
  farmNeedLevel: "wow-gold-farm-need-level",
  farmEmpty: "wow-gold-farm-empty",
  farmSkeleton: "wow-gold-farm-skeleton",
  farmSkeletonCard: "wow-gold-farm-skeleton-card",
  directionsSkeleton: "wow-gold-directions-skeleton",
  class: "wow-gold-class",
  classGroup: "wow-gold-class-group",
  gathering: "wow-gold-gathering",
  gatheringCard: "wow-gold-gathering-card",
  herbs: "wow-gold-herbs",
  herbRow: "wow-gold-herb-row",
  herbPrice: "wow-gold-herb-price",
  herbCheap: "wow-gold-herb-cheap",
  herbOthers: "wow-gold-herb-others",
  herbSummary: "wow-gold-herb-summary",
  herbEmpty: "wow-gold-herb-empty",
  herbsSkeleton: "wow-gold-herbs-skeleton",
  sell: "wow-gold-sell",
  dont: "wow-gold-dont",
  dontCount: "wow-gold-dont-count",
  dontRow: "wow-gold-dont-row",
} as const;

/** What the loading outlines draw: as many farm cards as the loaded list shows, each with this many lines under its rate. */
export const GOLD_SKELETON = { farms: FARMS_SHOWN, farmLines: 4 } as const;
export const GOLD_ICON_SIZE = 24;
export const GOLD_ITEM_ICON_SIZE = 24;
/** A herb that sells cheap beside the best is drawn fainter below its name. */
export const GOLD_CHEAP_OPACITY = 0.75;
/** Tips under "N more" fold shut; their titles say what is inside, this many of them. */
export const GOLD_MORE_SUMMARY_TITLES = 2;

/** The phone's own words for the Making gold screen; those the website says too are in the shared copy. */
export const GOLD_MESSAGES = {
  ...RETRY_MESSAGES,
  aboutTitle: "Where this comes from",
  farmsLoading: "Loading where to farm",
  farmsLoadError: "Couldn't load where to farm.",
  noFarms: "No farm spot is listed for your level. Try a level or two higher or lower.",
  moreSummary: (titles: readonly string[], rest: number): string => `${titles.join("; ")}${rest > 0 ? `; and ${rest} more` : ""}`,
  classHeading: (name: string): string => `${name} tips`,
  ticked: (title: string, done: number, total: number): string => `${title}, ticked. ${GOLD_COPY.dont.done(done, total)}.`,
  unticked: (title: string, done: number, total: number): string => `${title}, not ticked. ${GOLD_COPY.dont.done(done, total)}.`,
  dontIntro: "Tick these off as you go — your progress is saved on this phone.",
  rankLabel: (rank: number, name: string): string => `${rank}. ${name}`,
  /** The website's link text under a farm spot. */
  farmDirections: "Directions on the World Map",
} as const;

/** The About row: the page's price note, then how the farm spots are worked out with where the loot tables come from. */
export function goldNoteParagraphs() {
  return [[GOLD_COPY.priceNote], [GOLD_COPY.farm.method, CLASSIC_TAG]] as const;
}
