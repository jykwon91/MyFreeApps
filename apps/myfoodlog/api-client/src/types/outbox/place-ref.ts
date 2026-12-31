import type { PlaceCreateRequest } from "../place/place-create-request";

/**
 * Where a visit's place is: already on the server (chosen from the owner's own places), or still to be created. The
 * second carries the place's own request, which POST /places answers with the same place however often it is
 * sent, so a row can find its place's server id again after the app was closed, with nothing but its own payload.
 */
export type PlaceRef = { kind: "server"; place_id: string } | { kind: "queued"; place: PlaceCreateRequest };
