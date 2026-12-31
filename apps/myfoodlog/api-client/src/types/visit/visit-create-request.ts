import type { VisitFields } from "./visit-fields";

/** Body of POST /visits. It stores the confirmed place and the times, never the device's position. */
export interface VisitCreateRequest extends VisitFields {
  place_id: string;
}
