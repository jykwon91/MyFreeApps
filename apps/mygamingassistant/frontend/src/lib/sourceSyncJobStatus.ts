import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";

/** Queued or running: the source is syncing and Sync is unavailable. */
export function isActiveSyncJob(status: SourceSyncJobStatus): boolean {
  return status === "queued" || status === "running";
}
