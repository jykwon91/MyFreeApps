import type { RaidPrepStage } from "../../types/raidPrep/raidPrepStage";
import { stageProgress } from "../../lib/raidPrep/raidPrepProgress";

/** The words of the Raid preparation page, for the website and the phone. */
export const RAID_PREP_COPY = {
  title: "Raid preparation",
  subtitle: "What to do before each raid, in order, for your class and spec.",
  loadError: "Couldn't load the raid list. Check your connection and try again.",
  planError: "Couldn't load your gear plan.",
  bossesInOrder: (count: number) => `The ${count} bosses in order`,
  bossesNotPublished: "Boss names and loot aren't published yet.",
  yourLevel: "Your level",
  noReputation: "Blizzard announced no reputation requirement for this raid.",
  groupLead: "Blizzard publishes no required composition. Rules of thumb:",
  dutiesLead: "What your class is usually asked to do",
  everyPick: "You have every pre-raid pick.",
  gearHowBefore: "How to get each one, the dungeon runs and the route are on the",
  gearHowLink: "Pre-raid BiS plan",
  gearHowAfter: ".",
  nothingDone: "everything on the list is ticked",
  next: (title: string, progress: string | null) => `do next, ${title} (${progress})`,
  summaryLine: (raidName: string, next: RaidPrepStage | null) =>
    `${raidName}: ${next ? RAID_PREP_COPY.next(next.title, stageProgress(next)) : RAID_PREP_COPY.nothingDone}`,
  withoutPrices: "showing consumables without prices",
  untickAll: "Untick all for the next raid",
  noAuction: "Can't be bought at the auction house.",
  auctionHouse: "Auction house:",
  howToGet: "How to get it",
  cookIt: "Cook it:",
  cookLink: "recipe, ingredients and where they come from",
  madeWith: "Made with",
  materialsAtAuction: "Materials at the auction house",
  notInData: "Where it comes from isn't in our data.",
  whereFrom: "Where it comes from:",
  checked: (generatedAt: string, apiBuild: string, clientBuild: string) =>
    `Checked ${generatedAt}: Blizzard's Game Data API (build ${apiBuild}) and the Forever client files (build ${clientBuild}).`,
  otherRaids: (names: readonly string[]) =>
    `The client files also hold these raids, which Blizzard hasn't opened or announced a date for: ${names.join(", ")}.`,
} as const;
