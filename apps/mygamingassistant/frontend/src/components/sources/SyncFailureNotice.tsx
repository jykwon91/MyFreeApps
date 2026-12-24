import { LoadingButton } from "@platform/ui";

interface SyncFailureNoticeProps {
  reason: string | null;
  onRetry: () => void;
  isRetrying: boolean;
}

/** Why the last sync failed, with a Retry that starts a new one. */
export function SyncFailureNotice({ reason, onRetry, isRetrying }: SyncFailureNoticeProps) {
  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3"
      data-testid="sync-failure-notice"
    >
      <p className="text-xs text-destructive flex-1 min-w-0 break-words">
        Last sync failed: {reason ?? "no reason was recorded."}
      </p>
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
    </div>
  );
}
