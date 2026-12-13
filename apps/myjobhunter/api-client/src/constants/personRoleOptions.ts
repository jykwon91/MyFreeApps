import type { PersonRole } from "../types/person/person-role";
import type { PersonRoleOption } from "../types/person/person-role-option";
import { PERSON_ROLE_LABELS } from "./personRoleLabels";

/** Every relationship with its label, for a picker. */
export const PERSON_ROLE_OPTIONS: readonly PersonRoleOption[] = (
  Object.entries(PERSON_ROLE_LABELS) as [PersonRole, string][]
).map(([value, label]) => ({ value, label }));
