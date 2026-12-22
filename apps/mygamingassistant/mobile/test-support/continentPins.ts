import { DEFAULT_MAP_LAYERS } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import type { MapView, PlayerFaction, WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { markersByLayer, visibleLayerMarkers } from "@mygamingassistant/api-client/wow/worldMap/layerMarkers";
import { panelMarkers } from "@mygamingassistant/api-client/wow/worldMap/panelMarkers";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { MAP_CANVAS } from "../src/constants/wowMap";
import { PHONE_UNLOADED_LAYER_FILES } from "../src/constants/wowMapLayers";
import type { MapFrame } from "../src/types/MapFrame";
import type { MapPinTarget } from "../src/types/MapPinTarget";
import { mapPinTargets } from "../src/utils/mapPinTargets";
import { clusterScale } from "../src/utils/worldMapScreen";

interface Player {
  faction: PlayerFaction;
  classId: WowClassId;
  level: number;
}

/** The pins the Map tab draws on `map` at the whole-map zoom with the default layers on and nothing picked, as the screen works them out. */
export function defaultLayerPins(data: WorldMapData, map: MapView, frame: MapFrame, player: Player): MapPinTarget[] {
  const byLayer = markersByLayer(data, map, { ...player, ...PHONE_UNLOADED_LAYER_FILES });
  const markers = panelMarkers({ data, map, model: null, layerMarkers: visibleLayerMarkers(byLayer, DEFAULT_MAP_LAYERS), searchMarkers: null, selectedPoiId: null });
  return mapPinTargets(map, markers, clusterScale(frame, FULL_VIEW, MAP_CANVAS.clusterSpacing), null);
}
