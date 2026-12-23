import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepRaid } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepRaid";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import { RETRY_MESSAGES } from "./retry";

export { RAID_PREP_PATH as RAID_PREP_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepConfig";
export const RAID_PREP_TITLE = RAID_PREP_COPY.title;

/** The raids the phone has. Onyxia's Lair, with its attunement quests and resistance gear, comes later. */
export const PHONE_RAIDS: readonly RaidPrepRaid[] = RAID_PREP_RAIDS.filter((raid) => !raid.attunement);

export const RAID_PREP_ITEM_ICON_SIZE = 24 satisfies GameIconSize;
/** A stage's header ticks over as the player ticks: it is read out once the taps stop for this long. */
/** The stages the loaded screen has (the skeleton draws this many shut; the screen test holds it to the list). */
export const RAID_PREP_STAGE_COUNT = 8;

export const RAID_PREP_ANNOUNCE_DELAY_MS = 800;

export const RAID_PREP_TEST_IDS = {
  screen: "wow-raid-prep",
  settings: "wow-raid-prep-settings",
  picker: "wow-raid-prep-picker",
  note: "wow-raid-prep-note",
  summary: "wow-raid-prep-summary",
  stage: "wow-raid-prep-stage",
  next: "wow-raid-prep-next-stage",
  level: "wow-raid-prep-level",
  fact: "wow-raid-prep-fact",
  gearMissing: "wow-raid-prep-missing",
  duty: "wow-raid-prep-duty",
  supply: "wow-raid-prep-supply",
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
  raidLabel: "Raid",
  raidOption: (name: string, size: number) => `${name}, ${size} players`,
  notInApp: (name: string, shown: string) => `${name} isn't in the app yet. Showing ${shown}.`,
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
  bossesLabel: (count: number) => `${count} bosses`,
  untickedAll: (count: number) => (count === 1 ? "Unticked 1 supply" : `Unticked ${count} supplies`),
  recipesFailed: "Couldn't load the recipes that make the crafted consumables.",
  loadingRecipes: "Loading recipes",
  supplyCount: (count: number) => (count === 1 ? "1 consumable" : `${count} consumables`),
  dutyCount: (count: number) => (count === 1 ? "1 job" : `${count} jobs`),
} as const;
