import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import type { OwnPlaceChoice } from "../types/OwnPlaceChoice";

/** The places waiting on the phone first, then the saved ones, each as something to pick. */
export function ownPlaceChoices(pending: readonly PlaceCreateRequest[], saved: readonly Place[]): OwnPlaceChoice[] {
  return [
    ...pending.map((request): OwnPlaceChoice => ({ key: request.client_id, name: request.name, address: request.address, cuisine: request.cuisine, source: { kind: "pending", request } })),
    ...saved.map((place): OwnPlaceChoice => ({ key: place.id, name: place.name, address: place.address, cuisine: place.cuisine, source: { kind: "saved", place } })),
  ];
}
