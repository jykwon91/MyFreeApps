import type { VisitFields } from "../visit/visit-fields";
import type { PlaceRef } from "./place-ref";

/** What is needed to find a visit's server id (POST /visits is idempotent on its client_id): the visit and where its place is. */
export interface VisitRecipe {
  place: PlaceRef;
  visit: VisitFields;
}
