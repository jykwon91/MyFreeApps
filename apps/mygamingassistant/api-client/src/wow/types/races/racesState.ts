import type { RACES_STATUS } from "../../data/races/racesConfig";
import type { RacesData } from "./racesData";

/** The races data's load state (its own lazy chunks). */
export type RacesState =
  | { status: typeof RACES_STATUS.loading }
  | { status: typeof RACES_STATUS.ready; data: RacesData }
  | { status: typeof RACES_STATUS.error; retry: () => void };
