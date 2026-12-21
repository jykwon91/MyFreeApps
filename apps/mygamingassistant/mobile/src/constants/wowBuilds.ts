import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export const BUILDS_PAGE_PATH = "/wow-forever/builds" satisfies GameFeature["path"];
export const BUILDS_TITLE = BUILDS_COPY.title;

export const BUILDS_TEST_IDS = {
  screen: "wow-builds",
  settings: "wow-builds-settings",
  playstyles: "wow-builds-playstyles",
  summary: "wow-builds-summary",
  phase: "wow-builds-phase",
  talents: "wow-builds-talents",
  talentPlan: "wow-builds-talent-plan",
  nextPoints: "wow-builds-next-points",
  noTalentBuild: "wow-builds-no-talent-build",
  talentSkeleton: "wow-builds-talent-skeleton",
  places: "wow-builds-places",
  placeGroup: "wow-builds-place-group",
  placePick: "wow-builds-place-pick",
  placesSkeleton: "wow-builds-places-skeleton",
  gear: "wow-builds-gear",
  slotCard: "wow-gear-slot-card",
  unknownEpics: "wow-gear-unknown-epics",
  slotSkeleton: "wow-gear-slot-skeleton",
  slotsSkeleton: "wow-gear-slots-skeleton",
  itemRow: "wow-gear-item-row",
  nextUpgrade: "wow-gear-next-upgrade",
  sourceChip: "wow-gear-source-chip",
  footnotes: "wow-gear-footnotes",
  gives: "wow-builds-gives",
  whereToGet: "wow-builds-where-to-get",
  empty: "wow-builds-empty",
} as const;

/** How long the choices stay still before the result is read out, so a run of taps is read once. */
export const BUILDS_ANNOUNCE_DELAY_MS = 800;

export const BUILDS_ICON_SIZE = 32 satisfies GameIconSize;
export const BUILDS_TALENT_ICON_SIZE = 24 satisfies GameIconSize;
export const BUILDS_CHEVRON_SIZE = 20;

/** The phone's own words for the Playstyle builds screen; those the website says too are in the shared copy. */
export const BUILDS_MESSAGES = {
  ...RETRY_MESSAGES,
  loadingGear: "Loading the best gear for your build",
  loadingPlaces: "Loading where to go",
  talentsAnnounced: (title: string) => `talents: ${title}`,
  noTalentsAnnounced: "no talent build",
  gearAnnounced: (level: number) => `gear ready for level ${level}`,
  gearErrorAnnounced: "the gear couldn't load",
  buildAnnounced: (playstyle: string, talents: string, gear: string) => `${playstyle}, ${talents}, ${gear}`,
  warlocksOnly: "Talent builds cover Warlocks so far.",
  loadingTalents: "Loading the talent build",
  playstyleChoice: (label: string) => `${BUILDS_COPY.playstyleLabel}: ${label}`,
  whereToGetFor: (action: string, itemName: string) => `${action}, ${itemName}`,
} as const;
