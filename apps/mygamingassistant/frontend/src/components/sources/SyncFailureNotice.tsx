import { Button, LoadingButton, timeAgo } from "@platform/ui";
import { syncFailureDisplay } from "@/lib/syncFailureDisplay";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

interface SyncFailureNoticeProps {
  job: SourceSyncJob;
  onRetry: () => void;
  isRetrying: boolean;
  onEditScope: () => void;
}

/**
 * Why the last sync failed, from its error code, and the action that helps:
 * Retry for a passing problem, Edit scope for an unusable scope, none for a
 * deleted source. The recorded reason is shown below as the detail.
 */
export function SyncFailureNotice({ job, onRetry, isRetrying, onEditScope }: SyncFailureNoticeProps) {
  const { message, action } = syncFailureDisplay(job.error_code);
  const when = job.finished_at ? ` ${timeAgo(job.finished_at)}` : "";

  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3"
      data-testid="sync-failure-notice"
      data-error-code={job.error_code ?? ""}
    >
      <div className="flex-1 min-w-0 break-words">
        <p className="text-xs text-destructive">
          Last sync failed{when}: {message}
        </p>
        {job.error && job.error !== message && (
          <p className="text-xs text-muted-foreground mt-0.5">Details: {job.error}</p>
        )}
      </div>
      {action === "retry" && (
        <LoadingButton
          variant="secondary"
          size="sm"
          onClick={onRetry}
          isLoading={isRetrying}
          loadingText="Retrying…"
          className="shrink-0"
        >
          Retry sync
        </LoadingButton>
      )}
      {action === "edit_scope" && (
        <Button variant="secondary" size="sm" onClick={onEditScope} className="shrink-0">
          Edit scope
        </Button>
      )}
    </div>
  );
}
