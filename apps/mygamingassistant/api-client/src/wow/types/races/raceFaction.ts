import type { RACE_FACTION } from "../../data/races/racesConfig";

/** A playable race's faction. */
export type RaceFaction = (typeof RACE_FACTION)[keyof typeof RACE_FACTION];
