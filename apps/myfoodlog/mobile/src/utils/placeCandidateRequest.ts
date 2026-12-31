import { PLACE_PROVIDER } from "@myfoodlog/api-client/constants/placeProviders";
import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import type { CoarsePosition } from "../types/CoarsePosition";
import { singleLine } from "./controlCharacters";

/** The place the owner picked from an OpenStreetMap result, as POST /places takes it. It keeps the element's own position, not the phone's. */
export function candidateRequest(candidate: PlaceCandidate, clientId: string): PlaceCreateRequest {
  return {
    client_id: clientId,
    provider: PLACE_PROVIDER.OSM,
    provider_ref: candidate.provider_ref,
    name: singleLine(candidate.name),
    address: candidate.address === null ? null : singleLine(candidate.address) || null,
    cuisine: candidate.cuisine === null ? null : singleLine(candidate.cuisine) || null,
    lat: candidate.lat,
    lng: candidate.lng,
  };
}

/** The fields of the place-yourself form. */
export interface ManualPlaceInput {
  name: string;
  address: string;
  cuisine: string;
}

/**
 * A place the owner typed in, as POST /places takes it. It is saved where the phone last was (rounded to about 110 m,
 * and only if they tapped Find places this visit); the API needs a position, and without one it is 0, 0, which is
 * "unknown", not the equator.
 */
export function manualRequest(input: ManualPlaceInput, position: CoarsePosition | null, clientId: string): PlaceCreateRequest {
  return {
    client_id: clientId,
    provider: PLACE_PROVIDER.MANUAL,
    provider_ref: null,
    name: singleLine(input.name),
    address: singleLine(input.address) || null,
    cuisine: singleLine(input.cuisine) || null,
    lat: position?.lat ?? 0,
    lng: position?.lng ?? 0,
  };
}
