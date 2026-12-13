import { PERSON_ROLE_LABELS } from "../constants/personRoleLabels";
import type { PersonRole } from "../types/person/person-role";

/** True for a role this client knows; stored rows may carry one added later on the backend. */
export function isPersonRole(value: string): value is PersonRole {
  return Object.prototype.hasOwnProperty.call(PERSON_ROLE_LABELS, value);
}
