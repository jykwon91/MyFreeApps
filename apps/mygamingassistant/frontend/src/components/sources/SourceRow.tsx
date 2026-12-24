import { useState } from "react";
import { PlaySquare } from "lucide-react";
import { Button, ConfirmDialog, extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { SourceRowActions } from "@/components/sources/SourceRowActions";
import { SourceScopeEditor } from "@/components/sources/SourceScopeEditor";
import { SourceSyncChip } from "@/components/sources/SourceSyncChip";
import { SyncFailureNotice } from "@/components/sources/SyncFailureNotice";
import { useSourceSyncJob } from "@/hooks/useSourceSyncJob";
import {
  extractSourceUrl,
  formatSyncDate,
  scopeLabel,
  sourceKindLabel,
  truncateUrl,
} from "@/lib/sourceDisplay";
import { lastSyncCounts } from "@/lib/syncResult";
import { useDeleteSourceMutation, useReclassifySourceMutation } from "@/store/sourcesApi";
import type { Source } from "@/types/source";

interface SourceRowProps {
  source: Source;
}

export function SourceRow({ source }: SourceRowProps) {
  const sync = useSourceSyncJob(source);
  const [deleteSource, { isLoading: isDeleting }] = useDeleteSourceMutation();
  const [reclassifySource, { isLoading: isReclassifying }] = useReclassifySourceMutation();

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [reclassifyConfirmOpen, setReclassifyConfirmOpen] = useState(false);
  const [editingScope, setEditingScope] = useState(false);

  const url = extractSourceUrl(source.config_json);
  const counts = lastSyncCounts(source, sync.job);
  const scoped = Boolean(source.map_hint || source.game_hint);
  const syncBusy = sync.isStarting || sync.isActive;
  const busy = syncBusy || isDeleting || isReclassifying;

  const handleDelete = async () => {
    try {
      await deleteSource(source.id).unwrap();
      showSuccess("Source removed.");
      setDeleteConfirmOpen(false);
    } catch {
      showError("Failed to remove source.");
    }
  };

  const handleReclassify = async () => {
    try {
      const result = await reclassifySource(source.id).unwrap();
      setReclassifyConfirmOpen(false);
      if (result.total === 0) {
        showSuccess("No pending lineups to reclassify for this source.");
        return;
      }
      const unprocessed = result.total - result.reclassified - result.failed;
      const remainder =
        unprocessed > 0 ? ` (${unprocessed} still pending — run again)` : "";
      const failedNote = result.failed > 0 ? `, ${result.failed} failed` : "";
      showSuccess(
        `Reclassified ${result.reclassified} of ${result.total} pending ` +
          `lineup${result.total === 1 ? "" : "s"}${failedNote}${remainder}.`,
      );
    } catch (err: unknown) {
      setReclassifyConfirmOpen(false);
      showError(extractErrorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4" data-testid="source-row">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {/* Icon + info */}
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <PlaySquare className="w-5 h-5 mt-0.5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium rounded-full bg-muted px-2 py-0.5">
                {sourceKindLabel(source.kind)}
              </span>
              <span
                className={`text-xs font-medium rounded-full px-2 py-0.5 ${
                  scoped
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
                title="Classification scope — pending lineups from this source are locked to this map/game"
              >
                {scopeLabel(source)}
              </span>
              {sync.job && <SourceSyncChip job={sync.job} />}
              <span className="text-sm text-muted-foreground truncate" title={url}>
                {truncateUrl(url)}
              </span>
            </div>
            <div className="mt-1 text-xs text-muted-foreground space-x-3">
              <span>Last sync: {formatSyncDate(source.last_synced_at)}</span>
              {counts && (
                <>
                  <span>{counts.video_count ?? 0} videos</span>
                  <span>{counts.chapter_count ?? 0} lineups</span>
                  {(counts.error_count ?? 0) > 0 && (
                    <span className="text-destructive">{counts.error_count} errors</span>
                  )}
                </>
              )}
              {sync.job?.status === "running" && (
                <span className="text-primary">
                  So far: {sync.job.stats.video_count} videos, {sync.job.stats.chapter_count} lineups
                </span>
              )}
            </div>
          </div>
        </div>

        <SourceRowActions
          busy={busy}
          editingScope={editingScope}
          isReclassifying={isReclassifying}
          syncBusy={syncBusy}
          isStartingSync={sync.isStarting}
          onEditScope={() => setEditingScope(true)}
          onReclassify={() => setReclassifyConfirmOpen(true)}
          onSync={sync.startSync}
          onDelete={() => setDeleteConfirmOpen(true)}
        />
      </div>

      {sync.statusUnavailable && (
        <div
          className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border p-3"
          data-testid="sync-status-unavailable"
        >
          <p className="text-xs text-muted-foreground flex-1">
            Couldn't read this sync's status. It keeps trying.
          </p>
          <Button variant="secondary" size="sm" onClick={sync.retryStatus}>
            Check now
          </Button>
        </div>
      )}

      {sync.job?.status === "failed" && (
        <SyncFailureNotice
          reason={sync.job.error}
          onRetry={sync.startSync}
          isRetrying={sync.isStarting}
        />
      )}

      {editingScope && (
        <SourceScopeEditor source={source} onClose={() => setEditingScope(false)} />
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Remove this source?"
        description="Existing lineups from it will be kept."
        confirmLabel="Remove"
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteConfirmOpen(false)}
      />

      <ConfirmDialog
        open={reclassifyConfirmOpen}
        title="Reclassify pending lineups?"
        description={
          source.map_hint
            ? `Re-runs the AI classifier on this source's pending-review lineups, hard-locked to “${source.map_hint}”. Useful right after setting the map scope.`
            : "Re-runs the AI classifier on this source's pending-review lineups. Tip: set a map scope first so the classifier is hard-locked to the right map."
        }
        confirmLabel="Reclassify"
        isLoading={isReclassifying}
        onConfirm={handleReclassify}
        onCancel={() => setReclassifyConfirmOpen(false)}
      />
    </div>
  );
}
