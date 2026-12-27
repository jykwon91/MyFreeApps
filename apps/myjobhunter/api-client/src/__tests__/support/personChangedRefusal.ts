import { PERSON_MESSAGES } from "../../constants/personMessages";
import type { Person } from "../../types/person/person";
import type { PersonChangedError } from "../../types/person/person-changed-error";

/** The 409 PATCH /people/{id} answers with when the person changed since the version sent, as RTK Query rejects with it. */
export function personChangedRefusal(current: Person): PersonChangedError {
  return { status: 409, data: { detail: { code: "PERSON_CHANGED", message: PERSON_MESSAGES.changedElsewhere, current } } };
}
