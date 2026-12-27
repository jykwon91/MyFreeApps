import type { Person } from "../types/person/person";
import type { PersonChangedError } from "../types/person/person-changed-error";
import { isConflict } from "./isConflict";

function isPersonChanged(error: unknown): error is PersonChangedError {
  if (!isConflict(error)) return false;
  const data = (error as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return false;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail !== "object" || detail === null) return false;
  const { code, current } = detail as Record<string, unknown>;
  return code === "PERSON_CHANGED" && typeof current === "object" && current !== null;
}

/** The person as they are now, when a change was refused because they changed since it was decided on; otherwise null. */
export function personChangedCurrent(error: unknown): Person | null {
  return isPersonChanged(error) ? error.data.detail.current : null;
}
