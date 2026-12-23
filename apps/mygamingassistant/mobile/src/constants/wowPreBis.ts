import { PRE_BIS_SECTIONS } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { PreBisSection } from "@mygamingassistant/api-client/wow/types/preBis/preBisSection";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export { PRE_BIS_PATH as PRE_BIS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
export const PRE_BIS_TITLE = PRE_BIS_COPY.title;

/** The tabs' labels. "Dungeon runs" wraps in a four-tab control on a small phone, so its tab says "Dungeons" while its heading keeps the website's words. */
export const PRE_BIS_TAB_LABELS: Record<PreBisSection, string> = {
  slots: PRE_BIS_COPY.sections.slots.label,
  runs: "Dungeons",
  route: PRE_BIS_COPY.sections.route.label,
  enchants: PRE_BIS_COPY.sections.enchants.label,
};

/** The tabs: the website scrolls through the four parts, the phone shows one at a time. */
export const PRE_BIS_SEGMENTS = PRE_BIS_SECTIONS.map((id) => ({ value: id, label: PRE_BIS_TAB_LABELS[id] }));

/** How many outline cards each part draws while the plan loads, where the loaded count isn't known yet (the slots' is: `preBisSlotCount`). */
export const PRE_BIS_SKELETON_CARDS = { runs: 3, route: 4, enchants: 4 } as const;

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
  cardSkeleton: "wow-pre-bis-card-skeleton",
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
  /** A tick's name for a screen reader: the words shown beside the box (so Voice Control matches them), then what it is for. */
  tickName: (label: string, name: string) => `${label}: ${name}`,
  atAuction: (name: string) => `${name} at the auction house`,
  /** The owned-items notice: with no bags file kept, it says what it does tick, and the Advisor is where a file is added. */
  wornOnly: "MGA ticks what you wear.",
  addBags: "Add your bags and bank in the Advisor",
  updateBags: "Update your bags and bank in the Advisor",
  wornFrom: "What you wear is from Blizzard, as of your last log out.",
  stepOf: (index: number, count: number, title: string) => `Step ${index} of ${count}: ${title}`,
} as const;
