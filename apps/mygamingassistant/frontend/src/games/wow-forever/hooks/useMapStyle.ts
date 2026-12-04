import { useSyncExternalStore } from "react";
import { MAP_STYLE, MAP_STYLE_STORAGE_KEY } from "@/games/wow-forever/data/worldMap/mapStyle";
import { onStoredElsewhere, readStored, writeStored } from "@/games/wow-forever/lib/platform/deviceStorage";
import type { MapStyle } from "@/games/wow-forever/types/mapStyle/mapStyle";
import { parseMapStyle } from "@/games/wow-forever/worldMap/mapStyle";

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const stopWatching = onStoredElsewhere([MAP_STYLE_STORAGE_KEY], listener);
  return () => {
    listeners.delete(listener);
    stopWatching();
  };
}

function read(): MapStyle {
  return readStored(MAP_STYLE_STORAGE_KEY, parseMapStyle, MAP_STYLE.drawn);
}

function setMapStyle(style: MapStyle): void {
  writeStored(MAP_STYLE_STORAGE_KEY, style);
  for (const listener of listeners) listener();
}

/**
 * The player's Map / Satellite choice, saved on this device. It is a
 * preference: a map with no satellite view just shows its drawn art and the
 * choice stays, so the next zone that has one shows it again.
 */
export function useMapStyle(): [MapStyle, (style: MapStyle) => void] {
  const style = useSyncExternalStore(subscribe, read, () => MAP_STYLE.drawn);
  return [style, setMapStyle];
}
