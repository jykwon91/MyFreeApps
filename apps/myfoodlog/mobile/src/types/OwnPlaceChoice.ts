import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";

/** One of the owner's own places to go back to: one saved on the server, or one saved on the phone and not sent yet. */
export interface OwnPlaceChoice {
  key: string;
  name: string;
  address: string | null;
  cuisine: string | null;
  source: { kind: "saved"; place: Place } | { kind: "pending"; request: PlaceCreateRequest };
}
