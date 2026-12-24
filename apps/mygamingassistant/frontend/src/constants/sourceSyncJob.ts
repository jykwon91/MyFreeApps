import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";

/** How often an active sync job is re-read. */
export const SYNC_JOB_POLL_MS = 3000;

/** How often a sync chip re-renders so its relative time stays true. */
export const SYNC_CHIP_CLOCK_MS = 30_000;

interface SyncJobStatusDisplay {
  label: string;
  /** Which of the job's times the chip's relative time is from. */
  timeField: "created_at" | "started_at" | "finished_at";
  className: string;
}

export const SYNC_JOB_STATUS_DISPLAY: Record<SourceSyncJobStatus, SyncJobStatusDisplay> = {
  queued: { label: "Queued", timeField: "created_at", className: "bg-muted text-muted-foreground" },
  running: { label: "Syncing", timeField: "started_at", className: "bg-primary/10 text-primary" },
  succeeded: {
    label: "Succeeded",
    timeField: "finished_at",
    className: "bg-green-500/10 text-green-700 dark:text-green-400",
  },
  failed: { label: "Failed", timeField: "finished_at", className: "bg-destructive/10 text-destructive" },
};
