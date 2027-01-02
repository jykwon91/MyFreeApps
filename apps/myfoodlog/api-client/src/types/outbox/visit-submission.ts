import type { DishFields } from "../dish/dish-fields";
import type { PlaceCreateRequest } from "../place/place-create-request";
import type { VisitFields } from "../visit/visit-fields";
import type { PhotoSubmission } from "./photo-submission";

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
