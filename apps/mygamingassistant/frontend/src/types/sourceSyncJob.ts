import type { SourceSyncErrorCode } from "@/types/sourceSyncErrorCode";
import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";
import type { SyncCounts } from "@/types/syncCounts";

/** One sync of a source (POST /sources/{id}/sync, GET /sources/{id}/sync-jobs/{job_id}). */
export interface SourceSyncJob {
  id: string;
  source_id: string;
  status: SourceSyncJobStatus;
  /** Counts so far while running; the final counts once finished. */
  stats: SyncCounts;
  /** Set only when status is "failed": what to route on. */
  error_code: SourceSyncErrorCode | null;
  /** Set only when status is "failed": a short reason. */
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  /** When the job last changed or reported progress (its heartbeat). */
  last_activity_at: string;
}
