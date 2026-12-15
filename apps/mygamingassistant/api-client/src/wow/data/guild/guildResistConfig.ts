import type { SimResistSchool } from "../../types/guild/sim/simResistSchool";

/** The school chips, in the order the sim runs them. */
export const RESIST_SCHOOL_LABELS: Readonly<Record<SimResistSchool, string>> = {
  fire: "Fire",
  nature: "Nature",
  frost: "Frost",
};

/** The Resistance fights section's words. */
export const GUILD_RESIST_TEXT = {
  heading: "Resistance fights",
  intro:
    "Kept apart from the upgrades above, which leave resistance out. For each school, the crafts that raise a level 60 member's resistance, simulated in one boss fight: best and 2nd best per slot.",
  schoolLabel: "Resistance to",
  fight: (boss: string, raid: string) => `${boss}, ${raid}`,
  sources: "Where the numbers come from",
  tankOnly: "tank only",
  hitDamage: (min: number, max: number) =>
    min === max ? `${min.toLocaleString("en-US")} damage` : `${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")} damage`,
  assumptionsSummary: "What every number here assumes",
  leftOutSummary: "Why not shadow or arcane",
  resistance: (school: string, worn: number, after: number) => `${school} resistance ${worn} → ${after}`,
  noResults: "No level 60 member has results for this fight yet.",
  noneForFilter: "Nothing matches these filters for this fight.",
} as const;
