import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";

/** A "Find places" tap, from idle to what came back. */
export type FindPlacesState =
  | { status: "idle" }
  | { status: "busy" }
  | { status: "done"; items: readonly PlaceCandidate[]; attribution: string }
  | { status: "failed"; message: string };
