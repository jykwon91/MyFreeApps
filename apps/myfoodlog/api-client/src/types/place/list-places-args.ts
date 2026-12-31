import type { ListState } from "./list-state";

/** The filter of one GET /places listing; each one is its own cached list. */
export interface ListPlacesArgs {
  listState?: ListState;
}
