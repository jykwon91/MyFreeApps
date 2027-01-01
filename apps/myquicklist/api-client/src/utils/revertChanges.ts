import type { Entry } from "../types/entry/entry";

/**
 * Undoes one refused save on the note as it is now: each of `fields` (the
 * ones that save set and no later save also set) goes back to its value in
 * `before`. Every other field is left as it is.
 */
export function revertChanges(current: Entry, before: Entry, fields: ReadonlySet<keyof Entry>): Entry {
  const next: Entry = { ...current };
  for (const field of fields) Object.assign(next, { [field]: before[field] });
  return next;
}
