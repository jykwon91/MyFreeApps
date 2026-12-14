import { RARES_NOTE } from "@mygamingassistant/api-client/wow/data/rares/raresCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { RETRY_MESSAGES } from "./retry";
import { CLASSIC_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";

export { RARES_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
export const RARES_TITLE = "Rares";

export const RARES_TEST_ID = "wow-rares";
/** The screen's pieces, which its loading outline draws under the same names. */
export const RARES_TEST_IDS = {
  zone: "wow-rares-zone",
  filterBar: "wow-rares-filter-bar",
  macros: "wow-rares-macros",
  count: "wow-rares-count",
  card: "wow-rares-card",
  seen: "wow-rares-seen",
  seenChip: "wow-rares-seen-chip",
  drops: "wow-rares-drops",
  filters: "wow-rares-filters",
  levelFields: "wow-rares-level-fields",
} as const;

export const RARE_DROP_ICON_SIZE = 24;
/** Drops a card shows before "Show all": a few rares drop dozens of items. */
export const RARE_DROPS_SHOWN = 3;
/** Cards a loading outline draws: the same as the website's. */
export { RARES_SKELETON_ROWS as RARES_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/rares/raresConfig";
/** The count is read out once the changes have stopped for this long. */
export const RARES_COUNT_ANNOUNCE_DELAY_MS = 800;
/** The value the zone picker gives for "Every zone". */
export const RARES_EVERY_ZONE = "";

/** The phone's own words for the Rares screen; those the website says too are in the shared copy. */
export const RARES_MESSAGES = {
  ...RETRY_MESSAGES,
  loading: "Loading rares",
  loadError: "Couldn't load the rares.",
  zone: "Zone",
  everyZone: "Every zone",
  levelLegend: "Rare's level",
  lowestLevel: "Lowest level",
  highestLevel: "Highest level",
  yourLevel: "Your level",
  yourLevelHint: "Your level is used on other pages too.",
  confirmed: "Confirmed in Forever",
  fitsMyLevel: (below: number, above: number): string => `Fits my level (${below} below to ${above} above)`,
  seen: "Seen / killed",
  seenLabel: (name: string): string => `Seen / killed: ${name}`,
  /** What a screen reader hears after a tick. */
  ticked: (name: string, seen: number): string => `${name} seen / killed. ${seen} seen.`,
  unticked: (name: string, seen: number): string => `${name} not seen / killed. ${seen} seen.`,
  dropChance: (chance: string): string => `${chance} drop chance`,
  drops: "Drops",
  dropsNoun: "drops",
} as const;

/** The About row's paragraphs: the website's words, with the source tags between them. */
export function raresNoteParagraphs(confirmedCount: number | null) {
  return [
    [RARES_NOTE.classicBefore, CLASSIC_TAG, RARES_NOTE.classicAfter],
    [RARES_NOTE.seenBefore, { provenance: PROVENANCE.seen }, RARES_NOTE.seenAfter(confirmedCount)],
    [RARES_NOTE.respawn],
  ] as const;
}
