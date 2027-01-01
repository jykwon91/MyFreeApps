import type { Entry } from "../types/entry/entry";

/** What POST /entries/{id}/categorize sets: the note back to pending, its failure and guess cleared. */
export const CATEGORIZE_FIELDS: ReadonlySet<keyof Entry> = new Set<keyof Entry>([
  "category_status",
  "category_error",
  "suggested_list_id",
  "confidence",
]);

export const NO_FIELDS: ReadonlySet<keyof Entry> = new Set<keyof Entry>();
