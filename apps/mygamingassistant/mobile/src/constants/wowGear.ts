import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { GEAR_VIEW, GEAR_VIEWS } from "@mygamingassistant/api-client/wow/data/gear/gearViews";
import { RETRY_MESSAGES } from "./retry";

export const GEAR_PAGE_PATH = "/wow-forever/gear" satisfies GameFeature["path"];
export const GEAR_TITLE = GEAR_COPY.title;

/** The tables the phone has: the website's "My lists" (lists of your own, to edit and share) isn't built here yet. */
export const PHONE_GEAR_VIEWS = GEAR_VIEWS.filter((view) => view.id !== GEAR_VIEW.mine).map((view) => ({ value: view.id, label: view.label }));

export const GEAR_TEST_IDS = {
  screen: "wow-gear",
  settings: "wow-gear-settings",
  phase: "wow-gear-phase",
  views: "wow-gear-views",
  heading: "wow-gear-heading",
  results: "wow-gear-results",
  empty: "wow-gear-empty",
  headingSkeleton: "wow-gear-heading-skeleton",
  slotCard: "wow-gear-slot-card",
  unknownEpics: "wow-gear-unknown-epics",
  slotSkeleton: "wow-gear-slot-skeleton",
  slotsSkeleton: "wow-gear-slots-skeleton",
  itemRow: "wow-gear-item-row",
  nextUpgrade: "wow-gear-next-upgrade",
  sourceChip: "wow-gear-source-chip",
  footnotes: "wow-gear-footnotes",
} as const;

export const GEAR_ICON_SIZE = 32 satisfies GameIconSize;
export const GEAR_CHEVRON_SIZE = 20;

/** How long the choices stay still before the result is read out, so a run of taps is read once. */
export const GEAR_ANNOUNCE_DELAY_MS = 800;

/** The phone's own words for the Best gear screen; those the website says too are in the shared copy. */
export const GEAR_MESSAGES = {
  loadingGear: "Loading the best gear",
  retry: RETRY_MESSAGES.retry,
  retrying: RETRY_MESSAGES.retrying,
} as const;
