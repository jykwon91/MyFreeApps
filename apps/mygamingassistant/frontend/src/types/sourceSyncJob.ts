import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";
import type { SyncCounts } from "@/types/syncCounts";

/** One sync of a source (POST /sources/{id}/sync, GET /sources/{id}/sync-jobs/{job_id}). */
export interface SourceSyncJob {
  id: string;
  source_id: string;
  status: SourceSyncJobStatus;
  /** Counts so far while running; the final counts once finished. */
  stats: SyncCounts;
  /** A short reason, set only when status is "failed". */
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}
