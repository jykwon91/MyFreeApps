import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";

/** The place a visit is for: one already saved, or one to create with the visit. */
export type DraftPlace = { kind: "saved"; place: Place } | { kind: "new"; request: PlaceCreateRequest };
