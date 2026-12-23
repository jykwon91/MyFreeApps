import type { SimResistSchool } from "../../types/guild/sim/simResistSchool";

/** The school chips, in the order the sim runs them. */
export const RESIST_SCHOOL_LABELS: Readonly<Record<SimResistSchool, string>> = {
  fire: "Fire",
  nature: "Nature",
  frost: "Frost",
};

/** The schools with a fight, in the order the chips and the sim run them. */
export const RESIST_SCHOOLS = ["fire", "nature", "frost"] as const satisfies readonly SimResistSchool[];

const TANK_ONLY = "tank only";

function hitDamage(min: number, max: number): string {
  return min === max ? `${min.toLocaleString("en-US")} damage` : `${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")} damage`;
}

/** The Resistance fights section's words. */
export const GUILD_RESIST_TEXT = {
  heading: "Resistance fights",
  intro:
    "Kept apart from the upgrades above, which leave resistance out. For each school, the crafts that raise a level 60 member's resistance, simulated in one boss fight: best and 2nd best per slot.",
  schoolLabel: "Resistance to",
  fight: (boss: string, raid: string) => `${boss}, ${raid}`,
  sources: "Where the numbers come from",
  /** A boss spell's line: its damage, and who takes it when only the tank does. */
  hitLine: (name: string, min: number, max: number, isTankOnly: boolean) =>
    `${name}: ${hitDamage(min, max)}${isTankOnly ? ` (${TANK_ONLY})` : ""}`,
  /** Where a boss spell's damage and timing come from. */
  sourceLine: (name: string, source: string, cadence: string) => `${name}: ${source} ${cadence}`,
  /** What names the list of cards. */
  upgradesLabel: (count: number) => `${count} resistance upgrades`,
  assumptionsSummary: "What every number here assumes",
  leftOutSummary: "Why not shadow or arcane",
  resistance: (school: string, worn: number, after: number) => `${school} resistance ${worn} → ${after}`,
  noResults: "No level 60 member has results for this fight yet.",
  noneForFilter: "Nothing matches these filters for this fight.",
} as const;
