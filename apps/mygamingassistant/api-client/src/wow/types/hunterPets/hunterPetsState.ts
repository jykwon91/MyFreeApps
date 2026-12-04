import type { RetryableLoad } from "../shared/retryableLoad";
import type { HunterPetsData } from "./hunterPetsData";

/** The Hunter pets data's load state (its own lazy chunks). */
export type HunterPetsState = RetryableLoad<HunterPetsData>;
