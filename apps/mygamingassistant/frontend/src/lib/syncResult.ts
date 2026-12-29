import { abandonedChaptersLabel } from "@/lib/abandonedChaptersLabel";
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
  if ((s.abandoned_count ?? 0) > 0) parts.push(abandonedChaptersLabel(s.abandoned_count ?? 0));
  return parts.join(", ");
}

/** The toast for a sync job that just finished: a failed job says why, by its code. */
export function syncJobOutcome(job: SourceSyncJob): { ok: boolean; msg: string } {
  if (job.status === "failed") {
    const abandoned = job.stats.abandoned_count > 0 ? ` (${abandonedChaptersLabel(job.stats.abandoned_count)})` : "";
    return { ok: false, msg: `Sync failed — ${syncFailureDisplay(job.error_code).message}${abandoned}` };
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

/**
 * The chapters a sync abandoned, beside "Last sync". Unlike the other counts it shows for a failed
 * job too: a sync can abandon a chapter and still fail as a whole, and nothing else says so.
 */
export function lastSyncAbandoned(source: Source, job: SourceSyncJob | null): number {
  if (job?.status === "failed") return job.stats.abandoned_count;
  return lastSyncCounts(source, job)?.abandoned_count ?? 0;
}
