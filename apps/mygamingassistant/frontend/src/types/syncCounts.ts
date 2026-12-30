/** A sync's counts: `config_json.last_sync_stats`'s keys, and a sync job's `stats`. */
export interface SyncCounts {
  video_count: number;
  chapter_count: number;
  error_count: number;
  /** Listed entries YouTube marks private, deleted or members-only: left alone. */
  skipped_count: number;
  /** Chapters the sync gave up on after their last attempt: not retried until an operator resets them. */
  abandoned_count: number;
}
