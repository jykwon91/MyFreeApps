import type { SimMetricId } from "../../types/guild/sim/simMetricId";
import type { SimSlot } from "../../types/guild/sim/simSlot";

/** The Blizzard slot each sim slot is, so its results sit beside the worn item. */
export const BLIZZARD_SLOT_BY_SIM_SLOT: Readonly<Record<SimSlot, string>> = {
  head: "HEAD", neck: "NECK", shoulders: "SHOULDER", cloak: "BACK", chest: "CHEST", wrists: "WRIST",
  gloves: "HANDS", waist: "WAIST", legs: "LEGS", feet: "FEET", ring1: "FINGER_1", ring2: "FINGER_2",
  trinket1: "TRINKET_1", trinket2: "TRINKET_2", mainHand: "MAIN_HAND", twoHand: "MAIN_HAND",
  offHand: "OFF_HAND", shield: "OFF_HAND", ranged: "RANGED", relic: "RANGED",
};

export const SIM_METRIC_NAMES: Readonly<Record<SimMetricId, string>> = {
  dps: "DPS",
  threat: "threat",
  healing_tank: "tank healing",
  healing_raid: "raid healing",
  survival: "survival",
};

/** How many crafts a "judged without an effect" note names before "and N more". */
export const SIM_NOTE_NAME_LIMIT = 3;

/** How many crafts that weren't compared are named before the rest sit behind a button. */
export const SIM_NOT_COMPARED_SHOWN = 2;

export const GUILD_SIM_TEXT = {
  tag: "Simulated",
  tradeOff: "Trade-off",
  simulatedOn: (day: string) => `Simulated ${day}`,
  assumes: "Assumes",
  notCounted: "Not counted",
  notCountedLost: "Not counted (you lose it)",
  nothingWorn: "Nothing worn here",
  noChange: (name: string) => `No real change in ${name}`,
  /** Under the sim's 0.5% threshold, on an enchant shown because the slot is empty. */
  smallGain: (percent: string, name: string) => `Small: +${percent} ${name}`,
  better: (name: string) => `Better ${name}`,
  worse: (name: string) => `Worse ${name}`,
  fewerDeaths: (percent: string) => `${percent} fewer deaths`,
  moreDeaths: (percent: string) => `${percent} more deaths`,
  lessDamage: (percent: string) => `${percent} less damage taken`,
  moreDamage: (percent: string) => `${percent} more damage taken`,
  /** Added under the weights note while any result is stored. */
  explainer: "Cards marked Simulated come from fight simulations of level 60 characters instead.",
  problem: "Couldn't load simulation results, so these are all quick picks.",
  retry: "Retry",
  retrying: "Retrying…",
  notesSummary: (count: number) => `Notes on the simulation for ${count} ${count === 1 ? "member" : "members"}`,
  noResults: "quick picks. No simulation of their current gear yet: it changed since the last run, or something they wear can't be simulated.",
  wornEffect: (name: string, more: number) => `quick picks. The sim doesn't count an effect of ${name}${more > 0 ? ` (and ${more} more)` : ""} yet, so its numbers would be off.`,
  ability: (name: string, more: number) => `quick picks. The sim doesn't fully model ${name}${more > 0 ? ` (and ${more} more)` : ""} yet, so its numbers would be off.`,
  uncounted: (names: string) => `simulated, but some effects of these aren't counted, so they may be ranked too low: ${names}.`,
  andMore: (count: number) => `and ${count} more`,
  assumedByChange: (names: string) => `Rests on assumptions about ${names}`,
  assumedByWorn: (names: string) => `Every number here also assumes things about worn gear: ${names}`,
  assumedLost: "you lose it",
  notCompared: "Not compared, as the sim can't run",
  notComparedNote: "not compared, as the sim can't run them, so they could be upgrades.",
  showAll: (count: number) => `Show all ${count}`,
  showFewer: "Show fewer",
} as const;
