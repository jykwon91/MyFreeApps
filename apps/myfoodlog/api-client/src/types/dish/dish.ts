import type { Reaction } from "../reaction";

/** A dish as the API returns it. */
export interface Dish {
  id: string;
  client_id: string;
  visit_id: string;
  name: string;
  reaction: Reaction | null;
  order_again: boolean | null;
  source: string;
  created_at: string;
  updated_at: string;
}
