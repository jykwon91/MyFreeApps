import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";

/** What a tap on the map does: show a cluster's pins apart, pick a pin, open the map under it, or let go of the pick. */
export type MapTapResult =
  | { kind: "cluster"; members: readonly MapMarker[] }
  | { kind: "pin"; id: string }
  | { kind: "map"; mapId: number }
  | { kind: "clear" };
