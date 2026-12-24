import { useState } from "react";
import { LoadingButton, showError, showSuccess, extractErrorMessage } from "@platform/ui";
import { MapScopePicker, type MapScopeValue } from "@/components/sources/MapScopePicker";
import { NO_MAP_SCOPE } from "@/constants/mapScope";
import { useCreateSourceMutation } from "@/store/sourcesApi";
import type { SourceKind } from "@/types/source";

interface AddSourceFormProps {
  onAdded: () => void;
}

export function AddSourceForm({ onAdded }: AddSourceFormProps) {
  const [kind, setKind] = useState<SourceKind>("youtube_playlist");
  const [url, setUrl] = useState("");
  const [scope, setScope] = useState<MapScopeValue>(NO_MAP_SCOPE);
  const [createSource, { isLoading }] = useCreateSourceMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    try {
      await createSource({
        kind,
        url: url.trim(),
        game_hint: scope.game_hint,
        map_hint: scope.map_hint,
      }).unwrap();
      showSuccess("Source added — it will sync shortly.");
      setUrl("");
      setScope(NO_MAP_SCOPE);
      onAdded();
    } catch (err: unknown) {
      showError(extractErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-3 items-end">
        <div className="flex flex-col gap-1 shrink-0">
          <label htmlFor="source-kind" className="text-xs font-medium text-muted-foreground">
            Type
          </label>
          <select
            id="source-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as SourceKind)}
            className="h-11 sm:h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="youtube_playlist">Playlist</option>
            <option value="youtube_channel">Channel</option>
          </select>
        </div>

        <div className="flex flex-col gap-1 flex-1 min-w-0">
          <label htmlFor="source-url" className="text-xs font-medium text-muted-foreground">
            URL
          </label>
          <input
            id="source-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={
              kind === "youtube_playlist"
                ? "https://www.youtube.com/playlist?list=..."
                : "https://www.youtube.com/@handle"
            }
            className="h-11 sm:h-9 rounded-md border border-input bg-background px-3 text-sm w-full"
            required
          />
        </div>

        <LoadingButton
          type="submit"
          disabled={!url.trim()}
          isLoading={isLoading}
          loadingText="Adding…"
          className="h-11 sm:h-9 min-h-0 py-0 shrink-0"
        >
          Add source
        </LoadingButton>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">
          Classification scope (optional)
        </p>
        <MapScopePicker
          value={scope}
          onChange={setScope}
          disabled={isLoading}
          idPrefix="add-source-scope"
        />
        <p className="text-xs text-muted-foreground">
          Lock this source to a map so its lineups can't be mis-classified onto
          another map. You can change this later.
        </p>
      </div>
    </form>
  );
}
