import { MAX_MAP_SCALE } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import type { ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { routeFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import { useMemo, useState } from "react";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import { MAP_MESSAGES, MAP_ZOOM_BUTTON_FACTOR } from "../../../../constants/wowMap";
import type { MapCanvasAction } from "../../../../types/MapCanvasAction";
import type { MapViewed } from "../../../../types/MapViewed";
import type { WorldMapScreenState } from "../../../../types/WorldMapScreenState";
import { mapZoomColumnHeight } from "../../../../utils/mapCanvasMinHeight";
import { isAtFit, isAtMaxZoom, mapFrame, clampView, zoomAboutCentre } from "../../../../utils/worldMapScreen";
import MapCanvas from "../MapCanvas";
import MapZoomButtons from "../MapZoomButtons";
import DirectionsMapStrip from "./DirectionsMapStrip";

interface DirectionsMapViewProps {
  data: WorldMapData;
  screen: WorldMapScreenState;
  to: ResolvedEnd;
  /** The map's zoom and position, kept by Directions so they come back when its steps are shown and the map again. */
  viewed: MapViewed;
  setViewed: (viewed: MapViewed) => void;
  /** 1-based; null when none is picked. */
  step: number | null;
  onStep: (step: number) => void;
}

/** Directions' Map view: the route drawn on the pan-and-pinch map, with the strip under it that walks the route a leg at a time. */
export default function DirectionsMapView({ data, screen, to, viewed, setViewed, step, onStep }: DirectionsMapViewProps) {
  const { spacing } = useTheme();
  const { planner, map, model } = screen;
  const { from, directions, route } = planner;
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number } | null>(null);
  const frame = useMemo(() => (canvasSize ? mapFrame(canvasSize.width, canvasSize.height) : null), [canvasSize]);
  const rawView = viewed.mapId === map.id ? viewed.view : FULL_VIEW;
  const view = frame ? clampView(frame, rawView, MAX_MAP_SCALE) : rawView;
  const setView = (next: MapViewport) => setViewed({ mapId: map.id, view: next });
  const parent = map.parent === null ? null : (data.maps.get(map.parent) ?? null);
  const total = directions?.steps.length ?? 0;

  function zoomBy(factor: number) {
    if (frame) setView(zoomAboutCentre(frame, view, factor, MAX_MAP_SCALE));
  }

  const actions: MapCanvasAction[] = [
    { name: "zoomIn", label: MAP_MESSAGES.zoomIn, run: () => zoomBy(MAP_ZOOM_BUTTON_FACTOR) },
    { name: "zoomOut", label: MAP_MESSAGES.zoomOut, run: () => zoomBy(1 / MAP_ZOOM_BUTTON_FACTOR) },
    ...(parent ? [{ name: "up", label: MAP_MESSAGES.up(parent.name), run: () => screen.openMap(parent.id) }] : []),
  ];

  function wholeRoute() {
    const next = route ? routeFit(data, route, Date.now()) : null;
    if (next) screen.fitDirectionsMap(next);
  }

  return (
    <View style={{ flex: 1 }} testID={DIRECTIONS_TEST_IDS.mapView}>
      <View style={{ flex: 1, overflow: "hidden", minHeight: mapZoomColumnHeight(spacing) }}>
        <MapCanvas
          accessibilityLabel={`${DIRECTIONS_MESSAGES.mapLabel(from?.title ?? "", to.title)}. ${map.name}`}
          actions={actions}
          data={data}
          fit={screen.fit}
          frame={frame}
          linkPin={null}
          map={map}
          markers={[]}
          onCanvasSize={setCanvasSize}
          onClearSelection={() => undefined}
          onFitApplied={screen.clearFit}
          onLongPress={() => undefined}
          onOpenCluster={() => undefined}
          onOpenMap={screen.openMap}
          onSelect={() => undefined}
          onViewChange={setView}
          player={model?.player.world ?? null}
          route={route}
          selectedId={null}
          selectedName={null}
          view={view}
        />
        <MapZoomButtons
          bottom={0}
          canZoomIn={!isAtMaxZoom(view, MAX_MAP_SCALE)}
          canZoomOut={!isAtFit(view)}
          onFit={() => setView(FULL_VIEW)}
          onZoomIn={() => zoomBy(MAP_ZOOM_BUTTON_FACTOR)}
          onZoomOut={() => zoomBy(1 / MAP_ZOOM_BUTTON_FACTOR)}
        />
      </View>
      <DirectionsMapStrip
        directions={directions}
        faction={screen.settings.faction}
        from={from}
        isPlanning={planner.isPlanning}
        onNext={() => onStep(step === null ? 1 : Math.min(total, step + 1))}
        onPrev={() => onStep(step === null ? 1 : Math.max(1, step - 1))}
        onRetryWalk={planner.retryWalk}
        onWholeRoute={wholeRoute}
        step={step}
        to={to}
        walkStatus={planner.walkStatus}
      />
    </View>
  );
}
