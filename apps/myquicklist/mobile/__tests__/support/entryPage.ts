import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EntryListPage } from "@myquicklist/api-client/types/entry/entry-list-page";

/** One last page of GET /entries holding `items`. */
export function entryPage(...items: Entry[]): EntryListPage {
  return { items, has_more: false, next_cursor: null };
}
