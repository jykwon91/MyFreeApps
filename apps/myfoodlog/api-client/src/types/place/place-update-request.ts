import type { ListState } from "./list-state";

/** Body of PATCH /places/{id}: only the fields sent change. */
export interface PlaceUpdateRequest {
  /** Null takes the place off the go-back / skip list. */
  list_state?: ListState | null;
  /** True stops the finish-this-visit reminder for visits at this place. */
  never_nudge?: boolean;
}
