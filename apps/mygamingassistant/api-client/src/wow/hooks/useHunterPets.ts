import { loadHunterPets } from "../lib/hunterPets/loadHunterPets";
import type { HunterPetsState } from "../types/hunterPets/hunterPetsState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The Hunter pets data, loaded when the page opens. */
export function useHunterPets(): HunterPetsState {
  return useRetryableLoad(loadHunterPets);
}
