import { MAX_MAP_SCALE } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { childrenOf } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import type { MapMarker } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import { clusterFit } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { OptionSheet, useAnnouncement, useTheme } from "@platform/mobile";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MAP_MESSAGES, MAP_TEST_IDS, MAP_ZOOM_BUTTON_FACTOR } from "../../../constants/wowMap";
import { useMapTabMarkers } from "../../../hooks/useMapTabMarkers";
import type { MapCanvasAction } from "../../../types/MapCanvasAction";
import type { MapPress } from "../../../types/MapPress";
import type { MapViewed } from "../../../types/MapViewed";
import type { WorldMapScreenState } from "../../../types/WorldMapScreenState";
import { mapCanvasMinHeight, mapCardMaxHeight } from "../../../utils/mapCanvasMinHeight";
import { focusForScreenReader } from "../../../utils/screenReaderFocus";
import { clampView, isAtFit, isAtMaxZoom, mapFrame, zoomAboutCentre } from "../../../utils/worldMapScreen";
import MapCanvas from "./MapCanvas";
import MapHeaderBar from "./MapHeaderBar";
import MapLayersSheet from "./MapLayersSheet";
import MapPoiCard from "./MapPoiCard";
import MapPressSheet from "./MapPressSheet";
import MapZoomButtons from "./MapZoomButtons";

interface MapTabViewProps {
  data: WorldMapData;
  screen: WorldMapScreenState;
  isLayersOpen: boolean;
  setLayersOpen: (open: boolean) => void;
  press: MapPress | null;
  setPress: (press: MapPress | null) => void;
  /** The map's zoom and position, kept by the screen so they come back after the directions cover this tab. */
  viewed: MapViewed;
  setViewed: (viewed: MapViewed) => void;
}

/**
 * The Map tab: the map filling the screen under its header, the zoom buttons, and the picked place's card. The map's
 * zoom starts whole on every map opened, and a fit (a place picked, a link, a search's "Show all") zooms in on it.
 */
export default function MapTabView({ data, screen, isLayersOpen, setLayersOpen, press, setPress, viewed, setViewed }: MapTabViewProps) {
  const { map, settings, model, selectedPoiId, mapLayers, mapSearch } = screen;
  const [isZonesOpen, setZonesOpen] = useState(false);
  const [cluster, setCluster] = useState<readonly MapMarker[] | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number } | null>(null);
  // The title bar's height (it wraps at large text sizes): the tab keeps it and the map's least height.
  const [headerHeight, setHeaderHeight] = useState(0);
  // The card's drawn height, for the place it was drawn for: a new pick is measured again before the map looks at it.
  const [measuredCard, setMeasuredCard] = useState<{ poiId: string; height: number } | null>(null);
  const { spacing } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const card = useRef<ComponentRef<typeof View>>(null);
  const { markers, counts } = useMapTabMarkers(data, screen);

  const selected = selectedPoiId === null ? undefined : data.poiById.get(selectedPoiId);
  const selectedZone = selected ? data.zoneById.get(selected.zone) : undefined;
  const selectedRanked = model?.selected?.poi.id === selectedPoiId ? model?.selected : null;
  const isCardShown = Boolean(selected && selectedZone);
  // The card that covers the map's bottom: the one showing, or the one a pick on its way will show.
  const cardPoiId = isCardShown ? selectedPoiId : screen.fitPoiId;
  const cardHeight = measuredCard && measuredCard.poiId === cardPoiId ? measuredCard.height : null;
  const cardRoom = cardPoiId !== null && cardHeight !== null ? cardHeight + bottom + spacing.sm : 0;
  const frame = useMemo(() => (canvasSize ? mapFrame(canvasSize.width, canvasSize.height, cardRoom) : null), [canvasSize, cardRoom]);
  const rawView = viewed.mapId === map.id ? viewed.view : FULL_VIEW;
  // Kept to what can be seen: a card that opens or closes changes that.
  const view = frame ? clampView(frame, rawView, MAX_MAP_SCALE) : rawView;
  const setView = useCallback((next: MapViewport) => setViewed({ mapId: map.id, view: next }), [map.id, setViewed]);
  // A pick is looked at only once its own card is measured, so it lands above the card: the pick reaches the address
  // after its fit, so this goes by the place the fit is for, not by the card on screen.
  const isWaitingForCard = (screen.fitPoiId !== null && measuredCard?.poiId !== screen.fitPoiId) || (isCardShown && cardHeight === null);
  const fit = isWaitingForCard ? null : screen.fit;
  const children = childrenOf(data, map.id);
  const parent = map.parent === null ? null : (data.maps.get(map.parent) ?? null);

  useAnnouncement(MAP_MESSAGES.showing(map.name), "polite", { onChangeOnly: true });
  // A pick takes a screen reader to its card, which says the place and where it is (so nothing is announced as well).
  useEffect(() => {
    if (!selected || !selectedZone) return;
    const timer = setTimeout(() => focusForScreenReader(card.current), 0);
    return () => clearTimeout(timer);
  }, [selected, selectedZone]);

  function zoomBy(factor: number) {
    if (frame) setView(zoomAboutCentre(frame, view, factor, MAX_MAP_SCALE));
  }

  function openCluster(members: readonly MapMarker[]) {
    if (isAtMaxZoom(view, MAX_MAP_SCALE)) setCluster(members);
    else screen.fitTo(clusterFit(data, map, members));
  }

  const actions: MapCanvasAction[] = [
    { name: "zoomIn", label: MAP_MESSAGES.zoomIn, run: () => zoomBy(MAP_ZOOM_BUTTON_FACTOR) },
    { name: "zoomOut", label: MAP_MESSAGES.zoomOut, run: () => zoomBy(1 / MAP_ZOOM_BUTTON_FACTOR) },
    ...(parent ? [{ name: "up", label: MAP_MESSAGES.up(parent.name), run: () => screen.openMap(parent.id) }] : []),
    ...(children.length ? [{ name: "openZone", label: MAP_MESSAGES.openZone, run: () => setZonesOpen(true) }] : []),
  ];

  return (
    <View style={{ flex: 1, minHeight: headerHeight + mapCanvasMinHeight(spacing) }} testID={MAP_TEST_IDS.mapTab}>
      <View onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)} testID={MAP_TEST_IDS.mapHeader}>
        <MapHeaderBar hasZones={children.length > 0} map={map} onLayers={() => setLayersOpen(true)} onUp={() => parent && screen.openMap(parent.id)} onZones={() => setZonesOpen(true)} parent={parent} />
      </View>
      {/* What sits over the map (the zoom buttons, the card) is clipped to it. */}
      <View style={{ flex: 1, overflow: "hidden" }} testID={MAP_TEST_IDS.mapArea}>
        <MapCanvas
          accessibilityLabel={MAP_MESSAGES.mapLabel(map.name, markers.length)}
          actions={actions}
          data={data}
          fit={fit}
          frame={frame}
          onCanvasSize={setCanvasSize}
          map={map}
          markers={markers}
          onClearSelection={screen.clearSelection}
          onFitApplied={screen.clearFit}
          onLongPress={(x, y) => setPress({ mapId: map.id, mapName: map.name, x, y })}
          onOpenCluster={openCluster}
          onOpenMap={screen.openMap}
          onSelect={screen.select}
          onViewChange={setView}
          linkPin={screen.linkPin}
          player={model?.player.world ?? null}
          selectedId={selectedPoiId}
          selectedName={selected?.name ?? null}
          view={view}
        />
        <MapZoomButtons
          bottom={isCardShown ? (cardHeight ?? 0) + bottom + spacing.sm : bottom}
          canZoomIn={!isAtMaxZoom(view, MAX_MAP_SCALE)}
          canZoomOut={!isAtFit(view)}
          onFit={() => setView(FULL_VIEW)}
          onZoomIn={() => zoomBy(MAP_ZOOM_BUTTON_FACTOR)}
          onZoomOut={() => zoomBy(1 / MAP_ZOOM_BUTTON_FACTOR)}
        />
        {selected && selectedZone ? (
          <MapPoiCard
            focusRef={card}
            maxHeight={canvasSize ? mapCardMaxHeight(canvasSize.height, bottom, spacing) : undefined}
            onHeight={(height) => selectedPoiId !== null && setMeasuredCard({ poiId: selectedPoiId, height })}
            data={data}
            faction={settings.faction}
            onBackToList={screen.showList}
            onDirections={() => screen.openDirections(selected.id)}
            onClear={screen.clearSelection}
            poi={selected}
            ranked={selectedRanked}
            zone={selectedZone}
          />
        ) : null}
      </View>
      <OptionSheet
        isOpen={isZonesOpen}
        onClose={() => setZonesOpen(false)}
        onSelect={(id) => {
          setZonesOpen(false);
          screen.openMap(Number(id));
        }}
        options={children.map((child) => ({ value: String(child.id), label: child.name }))}
        title={MAP_MESSAGES.zonesSheet(map.name)}
        value={null}
      />
      <OptionSheet
        isOpen={cluster !== null}
        onClose={() => setCluster(null)}
        onSelect={(id) => {
          setCluster(null);
          screen.select(id);
        }}
        options={(cluster ?? []).map((marker) => ({ value: marker.id, label: marker.label }))}
        title={MAP_MESSAGES.clusterLabel(cluster?.length ?? 0)}
        value={null}
      />
      <MapLayersSheet
        classId={settings.classId}
        counts={counts}
        isOpen={isLayersOpen}
        isSearchShown={mapSearch.markers !== null}
        mapLayers={mapLayers}
        mapName={map.name}
        onClose={() => setLayersOpen(false)}
      />
      <MapPressSheet
        isOwnZone={settings.zoneId === null || settings.zoneId === press?.mapId}
        onClose={() => setPress(null)}
        onSetPosition={(spot) => {
          setPress(null);
          screen.changeSettings({ zoneId: spot.mapId, position: { x: spot.x, y: spot.y } });
          AccessibilityInfo.announceForAccessibility(MAP_MESSAGES.positionSaved(MAP_MESSAGES.positionAt(spot.mapName, formatCoord(spot.x), formatCoord(spot.y))));
        }}
        press={press}
      />
    </View>
  );
}
