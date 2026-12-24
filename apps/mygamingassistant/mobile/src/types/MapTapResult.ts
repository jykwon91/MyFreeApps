import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";

/** What a tap on the map does: show a cluster's pins apart, pick a pin, open the map under it, let go of the pick, or (choosing a spot for the directions) set the spot tapped, at its map percent. */
export type MapTapResult =
  | { kind: "cluster"; members: readonly MapMarker[] }
  | { kind: "pin"; id: string }
  | { kind: "map"; mapId: number }
  | { kind: "spot"; x: number; y: number }
  | { kind: "clear" };
