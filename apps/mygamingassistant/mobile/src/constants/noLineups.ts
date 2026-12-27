import type { Lineup } from "@mygamingassistant/api-client/types/game";

/** The lineups of a board that has none to ask for. One array, so what is derived from it isn't rebuilt on every draw. */
export const NO_LINEUPS: readonly Lineup[] = [];
