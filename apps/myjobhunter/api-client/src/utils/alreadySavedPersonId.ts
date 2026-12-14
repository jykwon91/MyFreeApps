import type { PersonAlreadySavedError } from "../types/person/person-already-saved-error";
import { isConflict } from "./isConflict";

function isPersonAlreadySaved(error: unknown): error is PersonAlreadySavedError {
  if (!isConflict(error)) return false;
  const data = (error as { data?: unknown }).data;
  if (typeof data !== "object" || data === null) return false;
  const detail = (data as { detail?: unknown }).detail;
  if (typeof detail !== "object" || detail === null) return false;
  const { code, existing_id } = detail as Record<string, unknown>;
  return code === "PERSON_ALREADY_SAVED" && typeof existing_id === "string";
}

/** Who already has this LinkedIn profile, when that's why a save was refused; otherwise null. */
export function alreadySavedPersonId(error: unknown): string | null {
  return isPersonAlreadySaved(error) ? error.data.detail.existing_id : null;
}
