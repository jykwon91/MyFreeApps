import type { RetryableLoad } from "../shared/retryableLoad";
import type { RacesData } from "./racesData";

/** The races data's load state (its own lazy chunks). */
export type RacesState = RetryableLoad<RacesData>;
