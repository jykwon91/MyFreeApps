import type { SourceSyncErrorCode } from "@/types/sourceSyncErrorCode";
import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";
import type { SyncFailureDisplay } from "@/types/syncFailureDisplay";

/** How often an active sync job is re-read. */
export const SYNC_JOB_POLL_MS = 3000;

/** After this many reads in a row fail, re-read every SYNC_JOB_SLOW_POLL_MS instead. */
export const SYNC_JOB_SLOW_AFTER_FAILURES = 3;
export const SYNC_JOB_SLOW_POLL_MS = 15_000;

/** After this many reads in a row fail, stop re-reading: only "Check now" reads again. */
export const SYNC_JOB_STOP_AFTER_FAILURES = 10;

/** How often a sync chip re-renders so its relative time stays true. */
export const SYNC_CHIP_CLOCK_MS = 30_000;

/** An active job with no activity for this long shows "no activity for N min" (it goes stale at 10). */
export const SYNC_JOB_IDLE_NOTICE_MS = 2 * 60_000;

/**
 * A Sync press answered with a job created more than this before the press
 * found a sync already queued (by another tab or the scheduler), not its own.
 * Covers clock skew between the browser and the server.
 */
export const SYNC_ALREADY_QUEUED_SKEW_MS = 5000;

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

export const SYNC_FAILURE_DISPLAY: Record<SourceSyncErrorCode, SyncFailureDisplay> = {
  scope_invalid: {
    message: "This source's map or game scope doesn't match a known map or game. Fix the scope, then sync.",
    action: "edit_scope",
  },
  source_deleted: { message: "The source was deleted before the sync ran.", action: "none" },
  list_failed: {
    message: "YouTube didn't return this source's video list. It may be temporary, or the link may no longer work.",
    action: "retry",
  },
  all_videos_failed: {
    message: "None of the new videos could be processed (fetching, downloading or saving their lineups failed).",
    action: "retry",
  },
  classifier_unavailable: {
    message:
      "The classifier could not run: the API key is missing or refused, billing failed, or the model isn't available. Fix the server's Anthropic settings, then sync again.",
    action: "none",
  },
  stale: { message: "The sync stopped without finishing (the server restarted).", action: "retry" },
  cancelled: { message: "The sync was stopped: the server shut down, or an operator cancelled it.", action: "retry" },
  unexpected: { message: "The sync stopped on an unexpected error.", action: "retry" },
};

/** A failed job with no code (none recorded): offer a retry. */
export const UNKNOWN_SYNC_FAILURE: SyncFailureDisplay = { message: "The sync failed.", action: "retry" };
