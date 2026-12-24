import { MAX_MAP_SCALE } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { isZoneView } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import type { ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { routeFit } from "@mygamingassistant/api-client/wow/worldMap/routeFits";
import { useEffect, useMemo, useRef, useState, type ComponentRef, type Ref } from "react";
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
import DirectionsPickBanner from "./DirectionsPickBanner";

interface DirectionsMapViewProps {
  data: WorldMapData;
  screen: WorldMapScreenState;
  to: ResolvedEnd;
  /** The map's zoom and position, kept by Directions so they come back when its steps are shown and the map again. */
  viewed: MapViewed;
  setViewed: (viewed: MapViewed) => void;
  /** 1-based; null when none is picked. */
  step: number | null;
  onPrev: () => void;
  onNext: () => void;
  /** The strip's step line, for a screen reader to be taken to. */
  stepLineRef: Ref<ComponentRef<typeof View>>;
  /** A tap on a zone's ground while a spot is being chosen (the map percent), which the planner is told. */
  onSpot: (x: number, y: number) => void;
}

/** Directions' Map view: the route drawn on the pan-and-pinch map, with the strip under it that walks the route a leg at a time. */
export default function DirectionsMapView({ data, screen, to, viewed, setViewed, step, onPrev, onNext, stepLineRef, onSpot }: DirectionsMapViewProps) {
  const { spacing } = useTheme();
  const { planner, map, model } = screen;
  const { from, directions, route, picking } = planner;
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number } | null>(null);
  const frame = useMemo(() => (canvasSize ? mapFrame(canvasSize.width, canvasSize.height) : null), [canvasSize]);
  const rawView = viewed.mapId === map.id ? viewed.view : FULL_VIEW;
  const view = frame ? clampView(frame, rawView, MAX_MAP_SCALE) : rawView;
  // The picked step's leg is the highlighted one, drawn from the step in this very render (never from a copy that lags it).
  const drawn = useMemo(() => (route ? { ...route, highlight: step } : null), [route, step]);
  // A fit is worked out for the canvas as it is when it is applied. If the canvas changes size after (the strip above or under it
  // changing height), a view nobody has moved since is fitted again for the new size.
  const lastFit = useRef<MapFit | null>(null);
  const isMoved = useRef(false);
  const fittedSize = useRef<{ width: number; height: number } | null>(null);
  const canvasSizeRef = useRef(canvasSize);
  const measured = (size: { width: number; height: number }) => {
    canvasSizeRef.current = size;
    setCanvasSize(size);
  };
  const { fitDirectionsMap, fit: waitingFit } = screen;
  useEffect(() => {
    const fitted = fittedSize.current;
    if (!canvasSize || !fitted || !lastFit.current || isMoved.current || lastFit.current.mapId !== map.id) return;
    // A newer zoom still waiting is applied for the new size when its turn comes; fitting the old one again would be the newest and retire it.
    if (waitingFit && waitingFit.nonce > lastFit.current.nonce) return;
    if (fitted.width === canvasSize.width && fitted.height === canvasSize.height) return;
    fittedSize.current = canvasSize;
    fitDirectionsMap({ ...lastFit.current, nonce: Date.now() });
  }, [canvasSize, map.id, waitingFit, fitDirectionsMap]);
  // MapCanvas calls onViewChange (a move, as far as this is told) and then onFitApplied (which says the view is the fit's again), in that order.
  const setView = (next: MapViewport) => {
    isMoved.current = true;
    setViewed({ mapId: map.id, view: next });
  };
  function fitApplied(applied: MapFit) {
    isMoved.current = false;
    lastFit.current = applied;
    fittedSize.current = canvasSizeRef.current;
    screen.clearFit(applied);
  }
  const parent = map.parent === null ? null : (data.maps.get(map.parent) ?? null);

  function zoomBy(factor: number) {
    if (frame) setView(zoomAboutCentre(frame, view, factor, MAX_MAP_SCALE));
  }

  const actions: MapCanvasAction[] = [
    { name: "zoomIn", label: MAP_MESSAGES.zoomIn, run: () => zoomBy(MAP_ZOOM_BUTTON_FACTOR) },
    { name: "zoomOut", label: MAP_MESSAGES.zoomOut, run: () => zoomBy(1 / MAP_ZOOM_BUTTON_FACTOR) },
    ...(parent ? [{ name: "up", label: MAP_MESSAGES.up(parent.name), run: () => screen.openDirectionsMap(parent.id) }] : []),
  ];

  function wholeRoute() {
    const next = route ? routeFit(data, route, Date.now()) : null;
    if (next) screen.fitDirectionsMap(next);
  }

  return (
    <View style={{ flex: 1 }} testID={DIRECTIONS_TEST_IDS.mapView}>
      <View style={{ flex: 1, overflow: "hidden", minHeight: mapZoomColumnHeight(spacing) }}>
        <MapCanvas
          accessibilityLabel={DIRECTIONS_MESSAGES.mapLabel(from?.title ?? null, to.title, map.name)}
          actions={actions}
          data={data}
          fit={screen.fit}
          frame={frame}
          linkPin={null}
          map={map}
          markers={[]}
          onCanvasSize={measured}
          onClearSelection={() => undefined}
          onFitApplied={fitApplied}
          onLongPress={() => undefined}
          onOpenCluster={() => undefined}
          onOpenMap={screen.openDirectionsMap}
          onSpot={picking ? onSpot : undefined}
          onSelect={() => undefined}
          onViewChange={setView}
          player={model?.player.world ?? null}
          route={drawn}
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
      {picking ? (
        <DirectionsPickBanner isZoneMap={isZoneView(map)} onCancel={planner.cancelPick} target={picking} />
      ) : (
        <DirectionsMapStrip
          directions={directions}
          faction={screen.settings.faction}
          from={from}
          isPlanning={planner.isPlanning}
          onNext={onNext}
          onPrev={onPrev}
          onRetryWalk={planner.retryWalk}
          onWholeRoute={wholeRoute}
          step={step}
          stepLineRef={stepLineRef}
          to={to}
          walkStatus={planner.walkStatus}
        />
      )}
    </View>
  );
}
