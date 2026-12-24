/** Why a failed sync job failed: the backend's `SOURCE_SYNC_ERROR_CODES` strings. */
export type SourceSyncErrorCode =
  | "scope_invalid"
  | "source_deleted"
  | "list_failed"
  | "all_videos_failed"
  | "classifier_unavailable"
  | "stale"
  | "cancelled"
  | "unexpected";
