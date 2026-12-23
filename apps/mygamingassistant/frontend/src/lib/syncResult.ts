import type { SyncStats } from "@/types/syncStats";

export function readSyncStats(configJson: Record<string, unknown>): SyncStats {
  return (configJson["last_sync_stats"] as SyncStats | undefined) ?? {};
}

export function formatSyncResult(s: SyncStats): string {
  const base = `${s.video_count ?? 0} videos, ${s.chapter_count ?? 0} lineups`;
  return (s.error_count ?? 0) > 0 ? `${base}, ${s.error_count} errors` : base;
}

/** The toast for a finished sync: a recorded failure reason is shown as an error. */
export function syncOutcome(s: SyncStats): { ok: boolean; msg: string } {
  const reason = s.errors?.[0];
  if (reason) return { ok: false, msg: `Sync failed — ${reason}` };
  return { ok: true, msg: `Sync complete — ${formatSyncResult(s)}.` };
}
