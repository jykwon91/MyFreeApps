/** A sync's counts: `config_json.last_sync_stats`'s keys, and a sync job's `stats`. */
export interface SyncCounts {
  video_count: number;
  chapter_count: number;
  error_count: number;
}
