import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapView } from "@mygamingassistant/api-client/wow/types/worldMap";
import { mapShows, worldToMap } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { clusterMarkers, type MarkerPx } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import type { MapPinTarget } from "../types/MapPinTarget";

/**
 * The pins on a map at a zoom: markers that would sit closer than the cluster spacing are one numbered pin, the
 * selected one always stands alone. `clusterScale` is `clusterScale()`'s answer for the screen's zoom.
 */
export function mapPinTargets(map: MapView, markers: readonly MapMarker[], clusterScale: number, selectedId: string | null): MapPinTarget[] {
  const placed = markers.flatMap((marker): MarkerPx[] => {
    const at = mapShows(map, marker.world) ? worldToMap(map, marker.world) : null;
    return at ? [{ marker, px: (at.x / 100) * MAP_W, py: (at.y / 100) * MAP_H }] : [];
  });
  return clusterMarkers(placed, clusterScale, selectedId).map(({ id, px, py, members }) => ({ id, px, py, members }));
}
