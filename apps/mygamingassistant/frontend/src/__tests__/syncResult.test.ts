import { describe, expect, it } from "vitest";
import { formatSyncResult, lastSyncCounts, syncJobOutcome } from "@/lib/syncResult";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

function job(overrides: Partial<SourceSyncJob>): SourceSyncJob {
  return {
    id: "j1",
    source_id: "s1",
    status: "succeeded",
    stats: { video_count: 0, chapter_count: 0, error_count: 0 },
    error: null,
    created_at: "2026-12-24T10:00:00Z",
    started_at: "2026-12-24T10:00:01Z",
    finished_at: "2026-12-24T10:05:00Z",
    ...overrides,
  };
}

describe("syncJobOutcome", () => {
  it("reports a succeeded job as a success with its counts", () => {
    expect(
      syncJobOutcome(job({ stats: { video_count: 2, chapter_count: 5, error_count: 0 } })),
    ).toEqual({ ok: true, msg: "Sync complete — 2 videos, 5 lineups." });
  });

  it("includes per-chapter errors in a succeeded job's counts", () => {
    expect(
      syncJobOutcome(job({ stats: { video_count: 1, chapter_count: 1, error_count: 2 } })).msg,
    ).toBe("Sync complete — 1 videos, 1 lineups, 2 errors.");
  });

  it("shows a failed job's reason as an error", () => {
    const out = syncJobOutcome(
      job({ status: "failed", error: "Could not list the source's videos (DownloadError)." }),
    );
    expect(out).toEqual({
      ok: false,
      msg: "Sync failed — Could not list the source's videos (DownloadError).",
    });
  });
});

describe("formatSyncResult", () => {
  it("reads the source's stored stats, missing keys as zero", () => {
    expect(formatSyncResult({ video_count: 3 })).toBe("3 videos, 0 lineups");
  });
});

describe("lastSyncCounts", () => {
  const src = (config: Record<string, unknown>): Source => ({
    id: "s1",
    kind: "youtube_playlist",
    config_json: config,
    game_hint: null,
    map_hint: null,
    last_synced_at: null,
    created_at: "2026-12-01T00:00:00Z",
    latest_sync_job: null,
  });
  const stored = { last_sync_stats: { video_count: 1, chapter_count: 2, error_count: 0 } };

  it("uses the stored stats only for a source with no job", () => {
    expect(lastSyncCounts(src(stored), null)).toEqual(stored.last_sync_stats);
    expect(lastSyncCounts(src({}), null)).toBeNull();
  });

  it("uses a succeeded job's counts", () => {
    const stats = { video_count: 5, chapter_count: 6, error_count: 1 };
    expect(lastSyncCounts(src(stored), job({ stats }))).toEqual(stats);
  });

  it("shows none for an active or failed job", () => {
    expect(lastSyncCounts(src(stored), job({ status: "running" }))).toBeNull();
    expect(lastSyncCounts(src(stored), job({ status: "failed", error: "x" }))).toBeNull();
  });
});
