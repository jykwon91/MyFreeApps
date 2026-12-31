import type { DishFields } from "../dish/dish-fields";
import type { PlaceCreateRequest } from "../place/place-create-request";
import type { VisitFields } from "../visit/visit-fields";

/** A photo to send with the visit: where its file waits on the phone, and when it was taken. */
export interface PhotoSubmission {
  client_id: string;
  file_uri: string;
  taken_at: string | null;
}

/** Everything one "Save" of the log-a-visit flow puts on the phone. */
export interface VisitSubmission {
  /** The signed-in account's outbox key. */
  account: string;
  /** When the owner saved it, which is what the server orders by. */
  captured_at: string;
  place: { kind: "server"; place_id: string } | { kind: "new"; request: PlaceCreateRequest };
  visit: VisitFields;
  dishes: readonly DishFields[];
  photos: readonly PhotoSubmission[];
}
