import type { DishFields } from "./dish-fields";

/** Body of POST /dishes. */
export interface DishCreateRequest extends DishFields {
  visit_id: string;
}
