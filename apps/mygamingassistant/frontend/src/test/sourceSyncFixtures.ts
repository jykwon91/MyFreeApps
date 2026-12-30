import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

export const ZERO_COUNTS = { video_count: 0, chapter_count: 0, error_count: 0, skipped_count: 0, abandoned_count: 0 } as const;

/** A queued sync job of source "s1", created now unless overridden. */
export function syncJob(overrides: Partial<SourceSyncJob> = {}): SourceSyncJob {
  const now = new Date().toISOString();
  return {
    id: "j1",
    source_id: "s1",
    status: "queued",
    stats: { ...ZERO_COUNTS },
    error_code: null,
    error: null,
    created_at: now,
    started_at: null,
    finished_at: null,
    last_activity_at: now,
    ...overrides,
  };
}

/** Source "s1", a playlist with no sync job unless given one. */
export function syncSource(overrides: Partial<Source> = {}): Source {
  return {
    id: "s1",
    kind: "youtube_playlist",
    config_json: { url: "https://www.youtube.com/playlist?list=PL1" },
    game_hint: null,
    map_hint: null,
    last_synced_at: null,
    created_at: "2026-12-01T00:00:00Z",
    latest_sync_job: null,
    ...overrides,
  };
}
