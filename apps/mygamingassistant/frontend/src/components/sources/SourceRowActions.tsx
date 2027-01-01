import { Pencil, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Button, LoadingButton } from "@platform/ui";

interface SourceRowActionsProps {
  /** Names the source in each button's accessible name (rows look alike to a screen reader). */
  sourceName: string;
  /** Any of the row's actions is in flight: the others wait. */
  busy: boolean;
  editingScope: boolean;
  isReclassifying: boolean;
  /** The sync is starting or its job is active. */
  syncBusy: boolean;
  isStartingSync: boolean;
  onEditScope: () => void;
  onReclassify: () => void;
  onSync: () => void;
  onDelete: () => void;
}

function syncLabel(syncBusy: boolean, isStartingSync: boolean): string {
  if (!syncBusy) return "Sync now";
  return isStartingSync ? "Starting…" : "Syncing…";
}

/**
 * A source row's buttons: 44px on phones, compact from `sm`. Each accessible
 * name starts with the button's visible text (WCAG 2.5.3), busy text included.
 */
export function SourceRowActions({
  sourceName,
  busy,
  editingScope,
  isReclassifying,
  syncBusy,
  isStartingSync,
  onEditScope,
  onReclassify,
  onSync,
  onDelete,
}: SourceRowActionsProps) {
  const reclassifyText = isReclassifying ? "Reclassifying…" : "Reclassify pending";
  const syncText = syncLabel(syncBusy, isStartingSync);

  return (
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      <Button
        variant="secondary"
        size="sm"
        onClick={onEditScope}
        disabled={busy || editingScope}
        aria-label={`Scope: edit classification scope of ${sourceName}`}
        className="gap-1.5"
      >
        <Pencil className="w-3.5 h-3.5" aria-hidden />
        Scope
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={onReclassify}
        disabled={busy}
        aria-label={`${reclassifyText}: ${sourceName}`}
        className="gap-1.5"
      >
        <Sparkles className={`w-3.5 h-3.5 ${isReclassifying ? "animate-pulse" : ""}`} aria-hidden />
        {reclassifyText}
      </Button>
      <LoadingButton
        variant="secondary"
        size="sm"
        onClick={onSync}
        disabled={busy}
        isLoading={syncBusy}
        loadingText={syncText}
        aria-label={`${syncText}: ${sourceName}`}
        className="gap-1.5"
      >
        <RefreshCw className="w-3.5 h-3.5" aria-hidden />
        Sync now
      </LoadingButton>
      <Button
        variant="secondary"
        size="sm"
        onClick={onDelete}
        disabled={busy}
        aria-label={`Delete ${sourceName}`}
        className="border-destructive/30 text-destructive hover:bg-destructive/10 min-w-[44px] sm:min-w-0"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden />
      </Button>
    </div>
  );
}
