import { LIBRARY_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import { LIBRARY_NOTE } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

export { LIBRARY_PAGE_PATH };
export const LIBRARY_TITLE = "Library books";

export const LIBRARY_TEST_ID = "wow-library";
/** The screen's pieces, which its loading outline draws under the same names. */
export const LIBRARY_TEST_IDS = {
  rewards: "wow-library-rewards",
  quest: "wow-library-quest",
  cards: "wow-library-cards",
  card: "wow-library-card",
  search: "wow-library-search",
  levels: "wow-library-levels",
  hideFound: "wow-library-hide-found",
  count: "wow-library-count",
  book: "wow-library-book",
  found: "wow-library-found",
} as const;

export const LIBRARY_ICON_SIZE = 32;
export const LIBRARY_REWARD_ICON_SIZE = 24;
/** Rows a loading outline draws for the library cards. */
export const LIBRARY_SKELETON_CARDS = 3;
/** The count is read out once the typing has stopped for this long. */
export const LIBRARY_COUNT_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the Library screen; those the website says too are in the shared copy. */
export const LIBRARY_MESSAGES = {
  loading: "Loading library books",
  loadError: "Couldn't load the library books.",
  searchLabel: "Search books",
  searchPlaceholder: "Name or description, e.g. gnome",
  levelLegend: "Item level",
  everyLevel: "Every level",
  level: (itemLevel: number): string => `Item level ${itemLevel}`,
  hideFound: "Hide found",
  found: "Found",
  /** One sentence for the two facts the game files don't say, in place of a "Not known yet" row for each. */
  turnInUnknown: "Who takes the books and how many a reward needs aren't known yet.",
  cards: "Library cards",
  cardsNote: "New in Forever. How you get one isn't known yet.",
  seenOn: "Seen in game",
  showFound: "Show found books",
  foundLabel: (name: string): string => `Found: ${name}`,
  /** What a screen reader hears after a tick. */
  ticked: (name: string, found: number, total: number): string => `${name} found. ${found} of ${total} found.`,
  unticked: (name: string, found: number, total: number): string => `${name} not found. ${found} of ${total} found.`,
  /** A book ticked while "Hide found" is on leaves the list: say where it went. */
  hiddenWhenFound: (name: string): string => `Marked ${name} found. Hidden while Hide found is on.`,
  rewardItem: (name: string, count: number): string => (count > 1 ? `${name} ×${count}` : name),
} as const;

/** The About row's paragraphs: the website's words, with the source tags between them. */
export const LIBRARY_NOTE_PARAGRAPHS = [
  [LIBRARY_NOTE.filesBefore, { provenance: PROVENANCE.client }, LIBRARY_NOTE.filesAfter],
  [LIBRARY_NOTE.seenBefore, { provenance: PROVENANCE.seen }, LIBRARY_NOTE.seenAfter],
  [LIBRARY_NOTE.unknown],
] as const;
