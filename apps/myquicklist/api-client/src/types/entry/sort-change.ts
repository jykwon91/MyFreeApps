/** A note the categorizer finished with since the last look (by client_id, which a saved note keeps), and where it went. */
export interface SortChange {
  clientId: string;
  filedIn: string | null;
}
