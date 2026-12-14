import { PERSON_ROLE_LABELS } from "../constants/personRoleLabels";
import { humanizeKey } from "./humanizeKey";
import { isPersonRole } from "./isPersonRole";

/** A person's relationship as people read it. Null when none was picked. */
export function formatPersonRole(role: string | null): string | null {
  if (role === null || role === "") return null;
  if (isPersonRole(role)) return PERSON_ROLE_LABELS[role];
  return humanizeKey(role);
}
