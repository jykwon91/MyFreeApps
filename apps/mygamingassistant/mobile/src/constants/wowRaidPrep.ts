import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export { RAID_PREP_PATH as RAID_PREP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
export const RAID_PREP_TITLE = RAID_PREP_COPY.title;

/** The raids the phone has: every raid the website's Raid preparation page offers. */
export const PHONE_RAIDS: readonly RaidPrepRaid[] = RAID_PREP_RAIDS;

export const RAID_PREP_ITEM_ICON_SIZE = 24 satisfies GameIconSize;
/** The stages the loaded screen has (the skeleton draws this many shut; the screen test holds it to the list). */
export const RAID_PREP_STAGE_COUNT = 8;

/** A stage's header ticks over as the player ticks: it is read out once the taps stop for this long. */
export const RAID_PREP_ANNOUNCE_DELAY_MS = 800;

export const RAID_PREP_TEST_IDS = {
  screen: "wow-raid-prep",
  settings: "wow-raid-prep-settings",
  note: "wow-raid-prep-note",
  summary: "wow-raid-prep-summary",
  stage: "wow-raid-prep-stage",
  level: "wow-raid-prep-level",
  fact: "wow-raid-prep-fact",
  gearMissing: "wow-raid-prep-missing",
  duty: "wow-raid-prep-duty",
  supply: "wow-raid-prep-supply",
  attunement: "wow-raid-prep-attunement",
  amulet: "wow-raid-prep-amulet",
  quest: "wow-raid-prep-quest",
  questDetail: "wow-raid-prep-quest-detail",
  questsSkeleton: "wow-raid-prep-quests-skeleton",
  resist: "wow-raid-prep-resist",
  resistItem: "wow-raid-prep-resist-item",
  supplyHeld: "wow-raid-prep-supply-held",
  supplyHowTo: "wow-raid-prep-supply-how-to",
  untickAll: "wow-raid-prep-untick-all",
  sources: "wow-raid-prep-sources",
  skeleton: "wow-raid-prep-skeleton",
  planSkeleton: "wow-raid-prep-plan-skeleton",
} as const;

/** What a stage with nothing to tick says under its title while shut, by the stage's id. */
export const RAID_STAGE_NOTES: Readonly<Record<string, string>> = {
  resistance: "What to build before going in",
  reputation: "Nothing required",
  group: "Rules of thumb",
};

/** The phone's own words for the page; those the website says too are in `RAID_PREP_COPY`. */
export const RAID_PREP_MESSAGES = {
  loading: "Loading raid preparation",
  retry: RETRY_MESSAGES.retry,
  retrying: RETRY_MESSAGES.retrying,
  raidLabel: "Raid size",
  /** Short enough not to wrap in half a phone's width: the website's "10 players" line above the name would take two lines here. */
  raidOption: (name: string, size: number) => `${name} (${size})`,
  gearTicked: (name: string) => `Ticked ${name}`,
  unknownRaid: (shown: string) => `That raid isn't one of the open raids. Showing ${shown}.`,
  stageTitle: (step: number, title: string) => `${step}. ${title}`,
  stageLabel: (step: number, title: string, summary: string) => `${step}. ${title}, ${summary}`,
  planLoading: "Loading your gear plan",
  planFailed: "Your gear plan didn't load",
  nothingToTick: "Nothing to tick",
  goToNext: "Go to it",
  goToNextLabel: (step: number, title: string) => `Go to it: ${step}. ${title}`,
  loadingSummary: (raidName: string) => `${raidName}: getting your plan ready`,
  tierWhy: (tier: string, why: string) => `${tier} · ${why}`,
  howToLabel: (howTo: string, name: string) => `${howTo}: ${name}`,
  dutyText: (text: string, spells: readonly string[]) => (spells.length > 0 ? `${text} (${spells.join(", ")})` : text),
  nextStage: (step: number, title: string) => `Next: ${step}. ${title}`,
  stageDone: (title: string, next: string | null) => `${title} done. ${next ? `Next: ${next}.` : "Everything on the list is ticked."}`,
  untickedAll: (count: number) => (count === 1 ? "Unticked 1 supply" : `Unticked ${count} supplies`),
  questsFailed: "Couldn't load who gives each quest and where.",
  loadingQuests: "Loading the quest details",
  loadingResist: "Loading the resistance gear",
  questPageLabel: (link: string, title: string) => `${link}: ${title}`,
  resistHowTo: (name: string) => `${RAID_PREP_COPY.howToGet}: ${name}`,
  recipesFailed: "Couldn't load the recipes that make the crafted consumables.",
  loadingRecipes: "Loading recipes",
} as const;
