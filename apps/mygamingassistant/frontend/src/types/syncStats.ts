import type { SyncCounts } from "@/types/syncCounts";

/** `config_json.last_sync_stats`: the source's latest sync, as the backend stores it. */
export interface SyncStats extends Partial<SyncCounts> {
  /** Why the sync failed (e.g. an unusable classification hint); absent on a clean sync. */
  errors?: string[];
}
