import type { PlaceCandidate } from "./place-candidate";

/** The result of GET /places/nearby and GET /places/search. */
export interface PlaceLookupResponse {
  items: PlaceCandidate[];
  /** What OpenStreetMap's licence asks every screen showing its data to say. */
  attribution: string;
}
