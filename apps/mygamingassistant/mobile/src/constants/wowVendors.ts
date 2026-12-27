import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { VerificationSummary } from "@mygamingassistant/api-client/wow/types/verification/verificationSummary";
import { RETRY_MESSAGES } from "./retry";

export { VENDORS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
export const VENDORS_TITLE = "Vendors";

export const VENDORS_TEST_ID = "wow-vendors";
/** The screen's pieces, which its loading outline draws under the same names. */
export const VENDORS_TEST_IDS = {
  filters: "wow-vendors-filters",
  comparing: "wow-vendors-comparing",
  directionsSkeleton: "wow-vendors-directions-skeleton",
  count: "wow-vendors-count",
  section: "wow-vendors-section",
  card: "wow-vendors-card",
  vendor: "wow-vendors-vendor",
  pick: "wow-vendors-pick",
  why: "wow-vendors-why",
  price: "wow-vendors-price",
  standing: "wow-vendors-standing",
  pvp: "wow-vendors-pvp",
  hall: "wow-vendors-hall",
  empty: "wow-vendors-empty",
} as const;

/** Cards and picks a loading outline draws: the same as the website's. */
export const VENDORS_SKELETON = { cards: 3, picks: 2 } as const;
export const VENDOR_ITEM_ICON_SIZE = 32;
/** The count is read out once the changes have stopped for this long. */
export const VENDORS_COUNT_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the Vendors screen; those the website says too are in the shared copy. */
export const VENDORS_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading vendors",
  loadError: VENDOR_TEXT.loadError,
  aboutTitle: "Where this list comes from",
  showAll: VENDOR_TEXT.showAll,
  showMore: (count: number): string => `Show ${count} more vendors`,
  showFewer: "Show fewer vendors",
} as const;

/** The About row's paragraphs: the website's note with its source tags, then the check against Blizzard's item API. */
export function vendorsNoteParagraphs(check: VerificationSummary) {
  return [[VENDOR_TEXT.note, CLASSIC_TAG, { provenance: PROVENANCE.client }], [VENDOR_TEXT.apiCheck(check)]] as const;
}
