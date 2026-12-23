export interface SyncStats {
  video_count?: number;
  chapter_count?: number;
  error_count?: number;
  /** Why the sync failed (e.g. an unusable classification hint); absent on a clean sync. */
  errors?: string[];
}
