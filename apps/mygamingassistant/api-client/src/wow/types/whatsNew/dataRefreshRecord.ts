import type { DataRefresh } from "./dataRefresh";

/** The whole refresh record: what the data was built from, and the newest build known (`check --record`). */
export interface DataRefreshRecord extends DataRefresh {
  /** The newest Forever client build known when `check --record` last ran, e.g. "1.60.1.71346". */
  newestKnownBuild: string;
  /** The day that build appeared, `YYYY-MM-DD` (UTC). */
  newestKnownOn: string;
}
