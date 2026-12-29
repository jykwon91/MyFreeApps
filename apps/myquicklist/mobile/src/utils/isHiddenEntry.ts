import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { unsavedIdOf } from "@myquicklist/api-client/utils/unsavedId";

/** Whether a note is waiting on its Undo: under the id it was deleted by, or (one deleted while still on the phone that got through meanwhile) its unsaved id. */
export function isHiddenEntry(entry: Entry, hiddenIds: ReadonlySet<string>): boolean {
  return hiddenIds.has(entry.id) || hiddenIds.has(unsavedIdOf(entry.client_id));
}
