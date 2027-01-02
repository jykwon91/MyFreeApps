import type { Reaction } from "../reaction";

/** What a dish says about itself: its POST /dishes body without the visit, which is found separately. */
export interface DishFields {
  client_id: string;
  name: string;
  reaction: Reaction | null;
  order_again: boolean | null;
}
