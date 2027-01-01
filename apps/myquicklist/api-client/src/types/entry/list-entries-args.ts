/** The filters of one GET /entries listing; each combination is its own cached list. */
export interface ListEntriesArgs {
  listId?: string;
  done?: boolean;
  /** Text search over every list. */
  q?: string;
}
