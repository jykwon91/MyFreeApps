import type { ListEntriesArgs } from "./list-entries-args";

/** One first-page read of a listing, to see whether its pending notes have been sorted. */
export interface PeekEntriesArgs {
  listing: ListEntriesArgs;
  limit: number;
}
