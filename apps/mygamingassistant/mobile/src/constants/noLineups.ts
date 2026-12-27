import type { Lineup, ZoneDensity } from "@mygamingassistant/api-client/types/game";

/** The lineups of a board that has none to ask for. One array, so what is derived from it isn't rebuilt on every draw. */
export const NO_LINEUPS: readonly Lineup[] = [];

/** The zone counts of a board that asks for no lineups: no area has any. */
export const NO_DENSITY: ZoneDensity = {};
