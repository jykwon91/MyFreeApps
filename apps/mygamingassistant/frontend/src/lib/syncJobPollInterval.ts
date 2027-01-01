import {
  SYNC_JOB_POLL_MS,
  SYNC_JOB_SLOW_AFTER_FAILURES,
  SYNC_JOB_SLOW_POLL_MS,
} from "@/constants/sourceSyncJob";

/** How often to re-read a watched sync job: 0 (not at all) while hidden or not wanted; slower after failures. */
export function syncJobPollInterval(wantsReads: boolean, visible: boolean, failedReads: number): number {
  if (!wantsReads || !visible) return 0;
  if (failedReads >= SYNC_JOB_SLOW_AFTER_FAILURES) return SYNC_JOB_SLOW_POLL_MS;
  return SYNC_JOB_POLL_MS;
}
