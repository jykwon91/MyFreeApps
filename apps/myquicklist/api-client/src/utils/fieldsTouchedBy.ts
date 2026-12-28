import type { Entry } from "../types/entry/entry";
import type { EntryUpdateRequest } from "../types/entry/entry-update-request";

// A move is the owner's decision: it also sets the sort status and clears the
// categorizer's error and guess, and may drop the tag (entryChanges.withChanges).
const MOVE_FIELDS: readonly (keyof Entry)[] = [
  "list_id",
  "category_status",
  "category_error",
  "suggested_list_id",
  "consume_tag",
];

/** The note fields a PATCH with `changes` may set, whatever their values before. */
export function fieldsTouchedBy(changes: EntryUpdateRequest): Set<keyof Entry> {
  const fields = new Set<keyof Entry>();
  if (changes.list_id !== undefined) for (const field of MOVE_FIELDS) fields.add(field);
  if (changes.done !== undefined) fields.add("done");
  if (changes.consume_tag !== undefined) fields.add("consume_tag");
  if (changes.text !== undefined) fields.add("text");
  return fields;
}
