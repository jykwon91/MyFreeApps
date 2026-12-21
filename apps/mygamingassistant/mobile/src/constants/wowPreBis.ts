import { PRE_BIS_SECTIONS } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export { PRE_BIS_PATH as PRE_BIS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
export const PRE_BIS_TITLE = PRE_BIS_COPY.title;

/** The tabs: the website scrolls through the four parts, the phone shows one at a time. */
export const PRE_BIS_SEGMENTS = PRE_BIS_SECTIONS.map((id) => ({ value: id, label: PRE_BIS_COPY.sections[id].label }));

export const PRE_BIS_TEST_IDS = {
  screen: "wow-pre-bis",
  settings: "wow-pre-bis-settings",
  note: "wow-pre-bis-note",
  owned: "wow-pre-bis-owned",
  summary: "wow-pre-bis-summary",
  slot: "wow-pre-bis-slot",
  slotWays: "wow-pre-bis-slot-ways",
  covered: "wow-pre-bis-covered",
  clash: "wow-pre-bis-clash",
  steps: "wow-pre-bis-quest-steps",
  run: "wow-pre-bis-run",
  leg: "wow-pre-bis-leg",
  enchant: "wow-pre-bis-enchant",
  oils: "wow-pre-bis-oils",
  price: "wow-pre-bis-price",
  skeleton: "wow-pre-bis-skeleton",
  summarySkeleton: "wow-pre-bis-summary-skeleton",
  sectionsSkeleton: "wow-pre-bis-sections-skeleton",
  slotSkeleton: "wow-pre-bis-slot-skeleton",
} as const;

export const PRE_BIS_PICK_ICON_SIZE = 32 satisfies GameIconSize;
export const PRE_BIS_ITEM_ICON_SIZE = 24 satisfies GameIconSize;
/** "Bags and bank last read 3 days ago" re-reads the clock this often. */
export const PRE_BIS_CLOCK_MS = 60_000;

/** A change to the ticks or the settings is read out once the taps stop for this long. */
export const PRE_BIS_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the plan; those the website says too are in the shared copy. */
export const PRE_BIS_MESSAGES = {
  loading: "Loading the pre-raid plan",
  retry: RETRY_MESSAGES.retry,
  retrying: RETRY_MESSAGES.retrying,
  sectionsLabel: "Part of the plan",
  withoutPrices: "showing the plan without prices",
  auctionRow: "Auction house",
  atAuction: (name: string) => `${name} at the auction house`,
  /** The owned-items notice: the phone can't add a bags file, so it says what it does know. */
  wornOnly: "MGA ticks what you wear. Adding your bags and bank from a Syndicator file is on the website.",
  wornFrom: "What you wear is from Blizzard, as of your last log out.",
  directionsTo: (place: string) => `Directions to ${place}`,
  stepOf: (index: number, count: number, title: string) => `Step ${index} of ${count}: ${title}`,
} as const;
