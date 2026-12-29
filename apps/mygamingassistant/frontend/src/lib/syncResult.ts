import { syncFailureDisplay } from "@/lib/syncFailureDisplay";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";
import type { SyncStats } from "@/types/syncStats";

export function readSyncStats(configJson: Record<string, unknown>): SyncStats {
  return (configJson["last_sync_stats"] as SyncStats | undefined) ?? {};
}

export function formatSyncResult(s: SyncStats): string {
  const parts = [`${s.video_count ?? 0} videos`, `${s.chapter_count ?? 0} lineups`];
  if ((s.error_count ?? 0) > 0) parts.push(`${s.error_count} errors`);
  if ((s.skipped_count ?? 0) > 0) parts.push(`${s.skipped_count} unavailable skipped`);
  if ((s.abandoned_count ?? 0) > 0) parts.push(`${s.abandoned_count} ${s.abandoned_count === 1 ? "chapter" : "chapters"} abandoned`);
  return parts.join(", ");
}

/** The toast for a sync job that just finished: a failed job says why, by its code. */
export function syncJobOutcome(job: SourceSyncJob): { ok: boolean; msg: string } {
  if (job.status === "failed") {
    return { ok: false, msg: `Sync failed — ${syncFailureDisplay(job.error_code).message}` };
  }
  return { ok: true, msg: `Sync complete — ${formatSyncResult(job.stats)}.` };
}

/**
 * The counts a row shows beside "Last sync": the shown job's, once it succeeded.
 * A source with no job yet (synced before jobs were recorded) shows its stored
 * last_sync_stats. A running job shows its progress instead, and a failed one
 * its reason, so neither shows counts here.
 */
export function lastSyncCounts(source: Source, job: SourceSyncJob | null): SyncStats | null {
  if (job === null) {
    return source.config_json["last_sync_stats"] === undefined ? null : readSyncStats(source.config_json);
  }
  return job.status === "succeeded" ? job.stats : null;
}
