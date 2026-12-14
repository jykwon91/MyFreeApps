import type { Person } from "./person";

/** Body of GET /people. */
export interface PersonListResponse {
  items: Person[];
  total: number;
}
