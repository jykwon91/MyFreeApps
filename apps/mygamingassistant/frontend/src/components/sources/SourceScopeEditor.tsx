import { useState } from "react";
import { Button, LoadingButton, extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { MapScopePicker, type MapScopeValue } from "@/components/sources/MapScopePicker";
import { useUpdateSourceMutation } from "@/store/sourcesApi";
import type { Source } from "@/types/source";

interface SourceScopeEditorProps {
  source: Source;
  onClose: () => void;
}

/** Inline editor for a source's classification scope (map / game lock). */
export function SourceScopeEditor({ source, onClose }: SourceScopeEditorProps) {
  const [updateSource, { isLoading: isSaving }] = useUpdateSourceMutation();
  const [draft, setDraft] = useState<MapScopeValue>({
    game_hint: source.game_hint,
    map_hint: source.map_hint,
  });

  const handleSave = async () => {
    try {
      await updateSource({ id: source.id, body: draft }).unwrap();
      showSuccess("Classification scope updated.");
      onClose();
    } catch (err: unknown) {
      showError(extractErrorMessage(err));
    }
  };

  return (
    <div className="rounded-md border bg-muted/30 p-3 space-y-3">
      <MapScopePicker
        value={draft}
        onChange={setDraft}
        disabled={isSaving}
        idPrefix={`scope-${source.id}`}
      />
      <div className="flex items-center gap-2 flex-wrap">
        <LoadingButton size="sm" onClick={handleSave} isLoading={isSaving} loadingText="Saving…">
          Save scope
        </LoadingButton>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <p className="text-xs text-muted-foreground">
          After changing the map, use “Reclassify pending” to re-run the
          classifier on this source's review queue.
        </p>
      </div>
    </div>
  );
}
