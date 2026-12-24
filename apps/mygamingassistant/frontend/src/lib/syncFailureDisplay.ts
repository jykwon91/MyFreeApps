import { SYNC_FAILURE_DISPLAY, UNKNOWN_SYNC_FAILURE } from "@/constants/sourceSyncJob";
import type { SourceSyncErrorCode } from "@/types/sourceSyncErrorCode";
import type { SyncFailureDisplay } from "@/types/syncFailureDisplay";

/** The copy and action for a failed job's code; never read from its message text. */
export function syncFailureDisplay(code: SourceSyncErrorCode | null): SyncFailureDisplay {
  // `??`: a tab on an older bundle may meet a code added since.
  if (code === null) return UNKNOWN_SYNC_FAILURE;
  return SYNC_FAILURE_DISPLAY[code] ?? UNKNOWN_SYNC_FAILURE;
}
