import type { RaidState } from "@mygamingassistant/api-client/wow/types/raid";
import type { ChipTone } from "@platform/mobile";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";

/** The phone's own page for opening a raid from a link: the website has none (a raid is reached from its Discord post). */
export const RAIDS_ENTRY_PATH = "/wow-forever/raids";
/** The route file the entry screen is, so a raid screen can tell whether it is in the stack. */
export const RAIDS_ENTRY_ROUTE = "raids/index";
export const RAID_ROUTE = "raids/[webId]";
/** The route param that names the raid page's section to scroll to once it has loaded. */
export const RAID_SECTION_PARAM = "section";
export const RAID_SECTION_GROUPS = "groups";

export const RAID_ENTRY_TITLE = "Raid sign-ups";
export const RAID_TITLE = "Raid";

/** The WoW menu's row for the entry screen: it sits in the section of the website page the menu row follows. */
export const RAID_MENU_ROW = {
  category: "gear",
  label: RAID_ENTRY_TITLE,
  description: "Open a raid link from Discord",
} as const;

export const RAID_ENTRY_COPY = {
  label: "Raid link",
  placeholder: "Paste the raid's link",
  explainer: "Tap Web view on the raid's Discord post, then copy the address from your browser.",
  open: "Open raid",
  opening: "Opening raid",
  paste: "Paste",
  nothingToPaste: "Nothing to paste — copy the raid link first.",
  notALink: "That isn't a raid link. Copy the address of the raid's page and paste it here.",
  plannerNote: "That's your group planner link. Planning groups works on the website; this opens the read-only raid page.",
  fieldName: "raid-link",
} as const;

export const RAID_MESSAGES = {
  openAnother: "Open another raid link",
  retry: "Try again",
  retrying: "Trying again…",
  invalidLink: "This link isn't a raid's. Check that you copied the whole address.",
  held: (wait: string) => `Too many requests. Reading the raid again in ${wait}.`,
  heldEnded: "Reading the raid again.",
  discordHint: "Sign up or change your sign-up there",
  refreshing: "Refreshing",
  heldStart: "Too many requests. The raid will be read again shortly.",
  showMore: "Show more",
  showLess: "Show less",
  absence: (count: number) => `Absence (${count})`,
} as const;

/** The state chip's colour: the words in it say the state, the colour only repeats it. */
export const RAID_STATE_TONES: Readonly<Record<RaidState, ChipTone>> = {
  open: "success",
  closed: "warning",
  started: "info",
  completed: "neutral",
  cancelled: "danger",
};

export const RAID_ICON_SIZE = 24 satisfies GameIconSize;
export const RAID_COLUMN_ACCENT_WIDTH = 3;
/** The banner's shape: the art is 1200 by 300. */
export const RAID_BANNER_ASPECT_RATIO = 4;
/** Lines of the leader's description shown before "Show more". */
export const RAID_DESCRIPTION_LINES = 6;
export const RAID_SKELETON_CARDS = 3;
export const RAID_SKELETON_ROWS = 4;
export const RAID_LOADING_LABEL = "Loading the raid";
export const RAID_ORDER_MIN_WIDTH = 24;

export const RAID_TEST_IDS = {
  entry: "wow-raids-entry",
  entryScreen: "wow-raids-entry-screen",
  field: "wow-raids-field",
  screen: "wow-raid",
  skeleton: "wow-raid-skeleton",
  notFound: "wow-raid-not-found",
  failure: "wow-raid-failure",
  held: "wow-raid-held",
  header: "wow-raid-header",
  banner: "wow-raid-banner",
  description: "wow-raid-description",
  groups: "wow-raid-groups",
  signups: "wow-raid-signups",
  card: "wow-raid-card",
  row: "wow-raid-row",
  lists: "wow-raid-lists",
  footer: "wow-raid-footer",
  noSignups: "wow-raid-no-signups",
  menuRow: "wow-menu-raid-link",
  icon: "wow-raid-icon",
} as const;
