import type { Source, SourceKind } from "@/types/source";

export function formatSyncDate(iso: string | null): string {
  if (!iso) return "Never";
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function extractSourceUrl(configJson: Record<string, unknown>): string {
  const url = configJson["url"] ?? configJson["channel_url"];
  return typeof url === "string" ? url : "";
}

export function truncateUrl(url: string, max = 60): string {
  return url.length > max ? `${url.slice(0, max)}…` : url;
}

export function sourceKindLabel(kind: SourceKind): string {
  return kind === "youtube_playlist" ? "Playlist" : "Channel";
}

/** Human label for a source's classification scope (shown as a row badge). */
export function scopeLabel(source: Source): string {
  if (source.map_hint) return source.map_hint;
  if (source.game_hint) return `${source.game_hint} (all maps)`;
  return "No scope";
}
