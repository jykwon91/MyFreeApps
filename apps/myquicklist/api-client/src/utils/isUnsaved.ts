import { UNSAVED_ID_PREFIX } from "../constants/unsavedEntry";
import type { Entry } from "../types/entry/entry";

/** A note still on its way to the server: it can't be moved, ticked or deleted yet. */
export function isUnsaved(entry: Entry): boolean {
  return entry.id.startsWith(UNSAVED_ID_PREFIX);
}
