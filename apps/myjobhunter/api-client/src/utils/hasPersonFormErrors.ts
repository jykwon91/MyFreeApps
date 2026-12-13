import type { PersonFormErrors } from "../types/person/person-form-errors";

/** True when the person form has anything stopping it from being sent. */
export function hasPersonFormErrors(errors: PersonFormErrors): boolean {
  return Object.keys(errors).length > 0;
}
