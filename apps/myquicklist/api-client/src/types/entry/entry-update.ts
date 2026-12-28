import type { Entry } from "./entry";
import type { ListEntriesArgs } from "./list-entries-args";

/** What a cached copy of a note becomes in one listing (null args: "Just captured"); null drops it there. */
export type EntryUpdate = (entry: Entry, args: ListEntriesArgs | null) => Entry | null;
