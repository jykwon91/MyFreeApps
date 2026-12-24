import { RefreshCw } from "lucide-react";
import { timeAgo } from "@platform/ui";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { SYNC_CHIP_CLOCK_MS, SYNC_JOB_STATUS_DISPLAY } from "@/constants/sourceSyncJob";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

interface SourceSyncChipProps {
  job: SourceSyncJob;
}

/** The source's sync state: Queued / Syncing / Succeeded / Failed, with how long ago. */
export function SourceSyncChip({ job }: SourceSyncChipProps) {
  // Re-render on a clock so "just now" becomes "2 minutes ago" on its own.
  useNow(SYNC_CHIP_CLOCK_MS);
  const display = SYNC_JOB_STATUS_DISPLAY[job.status];
  const at = job[display.timeField] ?? job.created_at;

  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 ${display.className}`}
      data-testid="source-sync-chip"
      data-status={job.status}
    >
      {job.status === "running" && <RefreshCw className="w-3 h-3 animate-spin" aria-hidden />}
      <span aria-live="polite">{display.label}</span>
      {/* Not announced: it changes on the clock, not with the sync. */}
      <span className="opacity-75" aria-hidden>
        · {timeAgo(at)}
      </span>
    </span>
  );
}
