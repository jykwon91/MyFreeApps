import type { HUNTER_PETS_STATUS } from "../../data/hunterPets/hunterPetsConfig";
import type { HunterPetsData } from "./hunterPetsData";

/** The Hunter pets data's load state (its own lazy chunks). */
export type HunterPetsState =
  | { status: typeof HUNTER_PETS_STATUS.loading }
  | { status: typeof HUNTER_PETS_STATUS.ready; data: HunterPetsData }
  | { status: typeof HUNTER_PETS_STATUS.error; retry: () => void };
