import { LoadingButton } from "@platform/ui";

interface SyncStatusUnavailableNoticeProps {
  /** Reads have stopped: only Check now reads again. */
  gaveUp: boolean;
  isChecking: boolean;
  onCheckNow: () => void;
}

/** The watched sync's status can't be read right now. */
export function SyncStatusUnavailableNotice({ gaveUp, isChecking, onCheckNow }: SyncStatusUnavailableNoticeProps) {
  return (
    <div
      role="status"
      className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border p-3"
      data-testid="sync-status-unavailable"
    >
      <p className="text-xs text-muted-foreground flex-1">
        {gaveUp
          ? "Couldn't read this sync's status, so it stopped checking. Check again when you're ready."
          : "Couldn't read this sync's status. It keeps trying."}
      </p>
      <LoadingButton
        variant="secondary"
        size="sm"
        onClick={onCheckNow}
        isLoading={isChecking}
        loadingText="Checking…"
        className="shrink-0"
      >
        Check now
      </LoadingButton>
    </div>
  );
}
