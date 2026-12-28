import type { Entry } from "./entry";

/** One page of GET /entries, newest capture first. */
export interface EntryListPage {
  items: Entry[];
  has_more: boolean;
  /** Pass back as `cursor` for the next page; null on the last page. */
  next_cursor: string | null;
}
