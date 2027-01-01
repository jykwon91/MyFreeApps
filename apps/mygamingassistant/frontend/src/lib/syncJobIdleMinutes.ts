import { SYNC_JOB_IDLE_NOTICE_MS } from "@/constants/sourceSyncJob";
import { isActiveSyncJob } from "@/lib/sourceSyncJobStatus";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

/** Whole minutes an active job has gone without activity, once past SYNC_JOB_IDLE_NOTICE_MS; else null. */
export function syncJobIdleMinutes(job: SourceSyncJob, now: number): number | null {
  if (!isActiveSyncJob(job.status)) return null;
  const idleMs = now - Date.parse(job.last_activity_at);
  if (idleMs < SYNC_JOB_IDLE_NOTICE_MS) return null;
  return Math.floor(idleMs / 60_000);
}
