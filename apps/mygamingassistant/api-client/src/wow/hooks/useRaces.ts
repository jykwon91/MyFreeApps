import { loadRaces } from "../lib/races/loadRaces";
import type { RacesState } from "../types/races/racesState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The races page's data, loaded on mount. */
export function useRaces(): RacesState {
  return useRetryableLoad(loadRaces);
}
