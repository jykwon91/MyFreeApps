import type { Entry } from "../types/entry/entry";

/**
 * Undoes one refused save on the note as it is now: every field the save
 * changed (`before` to `after`) goes back to `before`, unless something since
 * (a later save that succeeded) has moved it on. Fields the save didn't touch
 * are left as they are.
 */
export function revertChanges(current: Entry, before: Entry, after: Entry): Entry {
  const next: Entry = { ...current };
  for (const key of Object.keys(after) as (keyof Entry)[]) {
    if (after[key] === before[key] || current[key] !== after[key]) continue;
    Object.assign(next, { [key]: before[key] });
  }
  return next;
}
