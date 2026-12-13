import type { Person } from "./person";

/** A company's people as one of its applications shows them. */
export interface PeopleByApplication {
  forApplication: Person[];
  others: Person[];
}
