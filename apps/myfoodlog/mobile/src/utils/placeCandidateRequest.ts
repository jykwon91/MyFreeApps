import { PLACE_PROVIDER } from "@myfoodlog/api-client/constants/placeProviders";
import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import type { ManualPlaceInput } from "../types/ManualPlaceInput";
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

/**
 * A place the owner typed in, as POST /places takes it. It has no position: the phone's is used for the one lookup
 * and nothing else, so a place typed in is never placed where the owner happened to be.
 */
export function manualRequest(input: ManualPlaceInput, clientId: string): PlaceCreateRequest {
  return {
    client_id: clientId,
    provider: PLACE_PROVIDER.MANUAL,
    provider_ref: null,
    name: singleLine(input.name),
    address: singleLine(input.address) || null,
    cuisine: singleLine(input.cuisine) || null,
    lat: null,
    lng: null,
  };
}
