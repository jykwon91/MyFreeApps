import type { Person } from "./person";

/** The 409 from PATCH /people/{id} when the person changed since the version sent: `current` is them as they are now. */
export interface PersonChangedError {
  status: 409;
  data: { detail: { code: "PERSON_CHANGED"; message: string; current: Person } };
}
