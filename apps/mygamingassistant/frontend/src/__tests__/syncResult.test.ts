import { describe, expect, it } from "vitest";
import { formatSyncResult, lastSyncCounts, syncJobOutcome } from "@/lib/syncResult";
import { syncJob } from "@/test/sourceSyncFixtures";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

function job(overrides: Partial<SourceSyncJob>): SourceSyncJob {
  return syncJob({ status: "succeeded", started_at: "2026-12-24T10:00:01Z", finished_at: "2026-12-24T10:05:00Z", ...overrides });
}

const counts = (video_count: number, chapter_count: number, error_count: number, skipped_count = 0, abandoned_count = 0) => ({
  video_count,
  chapter_count,
  error_count,
  skipped_count,
  abandoned_count,
});

describe("syncJobOutcome", () => {
  it("reports a succeeded job as a success with its counts", () => {
    expect(
      syncJobOutcome(job({ stats: counts(2, 5, 0) })),
    ).toEqual({ ok: true, msg: "Sync complete — 2 videos, 5 lineups." });
  });

  it("includes per-chapter errors in a succeeded job's counts", () => {
    expect(
      syncJobOutcome(job({ stats: counts(1, 1, 2) })).msg,
    ).toBe("Sync complete — 1 videos, 1 lineups, 2 errors.");
  });

  it("includes unavailable entries it skipped", () => {
    expect(syncJobOutcome(job({ stats: counts(0, 0, 0, 3) })).msg).toBe(
      "Sync complete — 0 videos, 0 lineups, 3 unavailable skipped.",
    );
  });

  it("says how many chapters it abandoned", () => {
    expect(syncJobOutcome(job({ stats: counts(1, 2, 0, 0, 1) })).msg).toBe(
      "Sync complete — 1 videos, 2 lineups, 1 chapter abandoned.",
    );
    expect(syncJobOutcome(job({ stats: counts(1, 2, 0, 0, 3) })).msg).toBe(
      "Sync complete — 1 videos, 2 lineups, 3 chapters abandoned.",
    );
  });

  it("says how many chapters a failed job abandoned", () => {
    expect(
      syncJobOutcome(job({ status: "failed", error_code: "all_videos_failed", error: "x", stats: counts(0, 0, 1, 0, 2) })).msg,
    ).toMatch(/\. 2 chapters abandoned\.$/);
    expect(
      syncJobOutcome(job({ status: "failed", error_code: "all_videos_failed", error: "x", stats: counts(0, 0, 1) })).msg,
    ).not.toMatch(/abandoned/);
  });

  it("says why a failed job failed from its code", () => {
    const out = syncJobOutcome(
      job({ status: "failed", error_code: "all_videos_failed", error: "None of the 2 new videos could be fetched." }),
    );
    expect(out).toEqual({
      ok: false,
      msg: "Sync failed — None of the new videos could be processed (fetching, downloading or saving their lineups failed).",
    });
  });

  it("has a plain reason for a failed job with no code", () => {
    expect(syncJobOutcome(job({ status: "failed", error: "x" })).msg).toBe("Sync failed — The sync failed.");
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
    const stats = counts(5, 6, 1);
    expect(lastSyncCounts(src(stored), job({ stats }))).toEqual(stats);
  });

  it("shows none for an active or failed job", () => {
    expect(lastSyncCounts(src(stored), job({ status: "running" }))).toBeNull();
    expect(lastSyncCounts(src(stored), job({ status: "failed", error_code: "stale", error: "x" }))).toBeNull();
  });
});
