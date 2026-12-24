import { Pencil, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Button, LoadingButton } from "@platform/ui";

interface SourceRowActionsProps {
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

/** A source row's buttons: 44px on phones, compact from `sm`. */
export function SourceRowActions({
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
  return (
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      <Button
        variant="secondary"
        size="sm"
        onClick={onEditScope}
        disabled={busy || editingScope}
        aria-label="Edit classification scope"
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
        aria-label="Reclassify pending lineups"
        className="gap-1.5"
      >
        <Sparkles className={`w-3.5 h-3.5 ${isReclassifying ? "animate-pulse" : ""}`} aria-hidden />
        {isReclassifying ? "Reclassifying…" : "Reclassify pending"}
      </Button>
      <LoadingButton
        variant="secondary"
        size="sm"
        onClick={onSync}
        disabled={busy}
        isLoading={syncBusy}
        loadingText={isStartingSync ? "Starting…" : "Syncing…"}
        aria-label="Sync now"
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
        aria-label="Delete source"
        className="border-destructive/30 text-destructive hover:bg-destructive/10 min-w-[44px] sm:min-w-0"
      >
        <Trash2 className="w-3.5 h-3.5" aria-hidden />
        <span className="sr-only">Delete</span>
      </Button>
    </div>
  );
}
