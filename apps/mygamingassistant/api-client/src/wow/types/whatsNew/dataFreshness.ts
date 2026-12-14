/** How current the generated WoW data is, and what its item facts were last checked against. */
export interface DataFreshness {
  /** The Forever client build the data was generated from. */
  pinnedBuild: string;
  /** The newest Forever client build known when the refresh record was last written. */
  newestBuild: string;
  /** The day that newest build appeared, `YYYY-MM-DD` (UTC). */
  newestOn: string;
  /** True when a newer client build than the data's is known. */
  behind: boolean;
  /** The Game Data API build the item facts were compared with, or null when no check is recorded. */
  itemCheckApiBuild: string | null;
  /** The day of that check, `YYYY-MM-DD` (UTC). */
  itemCheckOn: string | null;
}
