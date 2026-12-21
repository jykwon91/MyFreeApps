import { CLOSE_SCORE_PCT } from "./gearPageConfig";

/** The words on a gear list's slot cards, item rows and footnotes: the website's and the phone's. */
export const GEAR_COPY = {
  classLabel: "Class",
  specLabel: "Spec",
  levelLabel: "Your level",
  factionLabel: "Faction",
  includePvp: "Include PvP gear (honor ranks and battleground reputations)",
  nothingToWear: "Nothing with stats you can wear here yet.",
  bindOnPickup: "Binds when picked up",
  pvp: "PvP",
  needs: (skill: string, rank: number) => `Needs ${skill} ${rank}`,
  reputation: (rank: string, faction: string) => `${rank} with ${faction}`,
  probablyFrom: (level: number) => `Probably from about level ${level}`,
  noLevelRequirement: "No level requirement",
  requiredLevel: (level: number) => `Req. level ${level}`,
  getItFrom: (required: string, level: number) => `${required} · get it from level ${level}`,
  scoreLine: (pctLabel: string, score: number) => `${pctLabel} · score ${score.toFixed(1)}`,
  nextUpgradeLead: (isEstimated: boolean, level: number) => `Next upgrade at ${isEstimated ? "about " : ""}level ${level}:`,
  pctOfYourBest: (pct: number) => `(${pct}% of your best now)`,
  unknownEpicsSummary: (count: number) => `${count} level 60 ${count === 1 ? "epic" : "epics"} with no known source`,
  unknownEpicsNote: "These may drop in a raid, and this list leaves raid loot out. Percentages are against the top pick above.",
  sourceKeyLead: (clientBuild: string) =>
    `“Game files” = the Forever client (${clientBuild}). “Classic data” = where the item came from in Classic (cmangos, GPL). “No Forever source” = the same, where the client has no table for it: it has no boss loot table, so boss drops carry it, and most dungeon drops show as “Source unknown”. Blizzard's API hasn't been checked for either.`,
  closeRule: `An item with a known source ranks above one with none unless the unknown one scores more than ${CLOSE_SCORE_PCT}% higher — the weights can't tell items that close apart.`,
  levelingWeights: "While leveling, every spec of a class uses one rule-of-thumb weighting. ",
  unknownLevelLeftOut: (count: number) => `${count} items are left out because nothing says what level you can get them at.`,
} as const;
