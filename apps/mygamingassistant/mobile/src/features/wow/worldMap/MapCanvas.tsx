import { MAP_H, MAP_W, MAX_MAP_SCALE } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import type { MapView, WorldMapData, WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import { fitTarget } from "@mygamingassistant/api-client/wow/worldMap/fitTarget";
import { mapShows } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { routeDrawing } from "@mygamingassistant/api-client/wow/worldMap/routeLayer";
import { worldToArtPixel } from "@mygamingassistant/api-client/wow/worldMap/artPixel";
import { isZoneView } from "@mygamingassistant/api-client/wow/worldMap/mapHitTest";
import type { MapFit, MapMarker, MapRoute } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { placeZoneLabels, zoneLabels } from "@mygamingassistant/api-client/wow/worldMap/zoneLabels";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { type AccessibilityActionEvent, Keyboard, type LayoutChangeEvent, useWindowDimensions, View } from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  useExclusiveGestures,
  useLongPressGesture,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import Svg from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { MAP_CANVAS, MAP_GESTURE_IDS, MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import type { MapCanvasAction } from "../../../types/MapCanvasAction";
import type { MapFrame } from "../../../types/MapFrame";
import type { MapLinkPin } from "../../../types/MapLinkPin";
import type { ScreenPoint } from "../../../types/ScreenPoint";
import { mapArtUrl } from "../../../utils/mapArtUrl";
import { mapPinTargets } from "../../../utils/mapPinTargets";
import { mapSpotResult } from "../../../utils/mapSpotResult";
import { mapTapResult } from "../../../utils/mapTapResult";
import {
  clusterScale,
  doubleTapView,
  focusView,
  panBy,
  pictureTransform,
  pointsPerArtPixel,
  screenToPicture,
  zoomAbout,
} from "../../../utils/worldMapScreen";
import MapArtFailed from "./MapArtFailed";
import MapGridLines from "./MapGridLines";
import MapPins from "./MapPins";
import MapZoneNames from "./MapZoneNames";
import RouteEndsLayer from "./RouteEndsLayer";
import RouteLegsLayer from "./RouteLegsLayer";

interface MapCanvasProps {
  data: WorldMapData;
  map: MapView;
  markers: readonly MapMarker[];
  selectedId: string | null;
  selectedName: string | null;
  player: WorldPoint | null;
  /** A link's spot, drawn as its own pin with its name. */
  linkPin: MapLinkPin | null;
  /** The trip to draw (directions' map): its legs, numbered stops, A and B. */
  route?: MapRoute | null;
  view: MapViewport;
  onViewChange: (view: MapViewport) => void;
  /** The canvas and the picture fitted in it, once laid out (with how much of it the card covers). */
  frame: MapFrame | null;
  onCanvasSize: (size: { width: number; height: number }) => void;
  /** Where to look once this map is on screen. */
  fit: MapFit | null;
  onFitApplied: (applied: MapFit) => void;
  onSelect: (poiId: string) => void;
  /** A numbered pin: show its places apart. */
  onOpenCluster: (members: readonly MapMarker[]) => void;
  onOpenMap: (mapId: number) => void;
  onClearSelection: () => void;
  /** Choosing a spot for the directions: a tap on a zone's ground sets that spot (at its map percent) instead of what a tap does otherwise. */
  onSpot?: (x: number, y: number) => void;
  /** A long press on this zone's ground, at its map percent. */
  onLongPress: (x: number, y: number) => void;
  /** What the screen reader's actions on the map do. */
  actions: readonly MapCanvasAction[];
  accessibilityLabel: string;
}

/**
 * One map with its art and pins, zoomed and moved with the fingers: pinch and drag together, double-tap to zoom in
 * (or back out from the deepest zoom). A tap lands on the nearest pin or cluster within reach, else on a continent
 * or the world opens the zone under it, else lets go of the selected place. A long press on a zone offers "I'm
 * here". The left edge is left to the system's swipe back. For a screen reader the map is one element, named after
 * its title, with actions for what the fingers do; the List tab is its full alternative.
 */
export default function MapCanvas(props: MapCanvasProps) {
  const { data, map, view, onViewChange, fit, onFitApplied, frame, onCanvasSize } = props;
  const { colors } = useTheme();
  // Each map's picture, and each retry of it, is one load: it's loading until it says it's in or that it failed.
  const [attempt, setAttempt] = useState(0);
  const artKey = `${map.id}-${attempt}`;
  const [failedArt, setFailedArt] = useState<string | null>(null);
  const [loadedArt, setLoadedArt] = useState<string | null>(null);
  const artFailed = failedArt === artKey;
  const isArtLoading = !artFailed && loadedArt !== artKey;
  // A pan or pinch runs on the UI thread: it moves the picture through these, and hands the view it ends on back.
  const live = useSharedValue<MapViewport>(view);
  const liveFrame = useSharedValue<MapFrame | null>(frame);
  const panLast = useSharedValue({ x: 0, y: 0 });
  const pinchLast = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);

  // The committed view is what the pins are laid out for; a gesture under way moves the picture ahead of it.
  useEffect(() => {
    live.set(view);
    liveFrame.set(frame);
    if (!frame) return;
    const transform = pictureTransform(frame, view);
    translateX.set(transform.translateX);
    translateY.set(transform.translateY);
    scale.set(transform.scale);
  }, [view, frame, live, liveFrame, translateX, translateY, scale]);

  useEffect(() => {
    if (!fit || fit.mapId !== map.id || !frame) return;
    const target = fitTarget(map, fit.points, fit.maxScale);
    onViewChange(target ? focusView(frame, target, MAX_MAP_SCALE) : FULL_VIEW);
    onFitApplied(fit);
  }, [fit, map, frame, onViewChange, onFitApplied]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }, { translateY: translateY.get() }, { scale: scale.get() }],
  }));

  const perPixel = frame ? pointsPerArtPixel(frame, view) : 1;
  // Names follow the phone's text size; zone names are fitted as if the map were that much smaller.
  const textScale = Math.min(useWindowDimensions().fontScale, MAP_CANVAS.maxTextScale);
  const pins = useMemo(
    () => (frame ? mapPinTargets(map, props.markers, clusterScale(frame, view, MAP_CANVAS.clusterSpacing), props.selectedId) : []),
    [frame, map, props.markers, view, props.selectedId],
  );
  const labels = useMemo(
    () => (frame && !isZoneView(map) ? placeZoneLabels(zoneLabels(data, map), (frame.frameWidth * view.scale) / textScale, (frame.frameHeight * view.scale) / textScale) : []),
    [frame, data, map, view.scale, textScale],
  );
  const { route = null } = props;
  const drawing = useMemo(() => (route ? routeDrawing(map, route) : null), [map, route]);
  const you = props.player && mapShows(map, props.player) ? worldToArtPixel(map, props.player) : null;
  const linked = props.linkPin && mapShows(map, props.linkPin.world) ? worldToArtPixel(map, props.linkPin.world) : null;
  const destination = linked && props.linkPin ? { ...linked, label: props.linkPin.label } : null;

  /** A gesture's point, from the gesture area (which starts past the swipe-back edge) to the canvas. */
  const onCanvas = (x: number, y: number): ScreenPoint => {
    "worklet";
    return { x: x + MAP_CANVAS.backSwipeEdge, y };
  };

  function tap(at: ScreenPoint) {
    // A tap on the map puts the keyboard away, as a tap outside a field does elsewhere.
    Keyboard.dismiss();
    if (!frame) return;
    const result = props.onSpot ? mapSpotResult(data, map, frame, view, at) : mapTapResult(data, map, pins, frame, view, at);
    if (result.kind === "cluster") props.onOpenCluster(result.members);
    else if (result.kind === "pin") props.onSelect(result.id);
    else if (result.kind === "map") props.onOpenMap(result.mapId);
    else if (result.kind === "spot") props.onSpot?.(result.x, result.y);
    else props.onClearSelection();
  }

  function longPress(at: ScreenPoint) {
    if (!frame || !isZoneView(map)) return;
    const point = screenToPicture(frame, view, at);
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return;
    props.onLongPress(point.x * 100, point.y * 100);
  }

  /** Moves the picture to a view under the fingers (on the UI thread). */
  const show = (next: MapViewport, onFrame: MapFrame) => {
    "worklet";
    live.set(next);
    const transform = pictureTransform(onFrame, next);
    translateX.set(transform.translateX);
    translateY.set(transform.translateY);
    scale.set(transform.scale);
  };
  const pan = usePanGesture({
    testID: MAP_GESTURE_IDS.pan,
    // Pans by the fingers' middle point, so a pinch doesn't drag the map with whichever finger moved last (Android).
    averageTouches: true,
    onActivate: () => {
      "worklet";
      panLast.set({ x: 0, y: 0 });
    },
    onUpdate: (event) => {
      "worklet";
      const onFrame = liveFrame.get();
      if (!onFrame) return;
      const last = panLast.get();
      panLast.set({ x: event.translationX, y: event.translationY });
      show(panBy(onFrame, live.get(), event.translationX - last.x, event.translationY - last.y, MAX_MAP_SCALE), onFrame);
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onViewChange, live.get());
    },
  });
  const pinch = usePinchGesture({
    testID: MAP_GESTURE_IDS.pinch,
    onActivate: () => {
      "worklet";
      pinchLast.set(1);
    },
    onUpdate: (event) => {
      "worklet";
      const onFrame = liveFrame.get();
      if (!onFrame) return;
      const factor = event.scale / pinchLast.get();
      pinchLast.set(event.scale);
      show(zoomAbout(onFrame, live.get(), factor, onCanvas(event.focalX, event.focalY), MAX_MAP_SCALE), onFrame);
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onViewChange, live.get());
    },
  });
  const singleTap = useTapGesture({ runOnJS: true, testID: MAP_GESTURE_IDS.tap, onActivate: (event) => tap(onCanvas(event.x, event.y)) });
  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    testID: MAP_GESTURE_IDS.doubleTap,
    onActivate: (event) => {
      if (frame) onViewChange(doubleTapView(frame, view, onCanvas(event.x, event.y), MAP_CANVAS.doubleTapFactor, MAX_MAP_SCALE));
    },
  });
  const hold = useLongPressGesture({
    runOnJS: true,
    minDuration: MAP_CANVAS.longPressMs,
    testID: MAP_GESTURE_IDS.longPress,
    onActivate: (event) => longPress(onCanvas(event.x, event.y)),
  });
  const taps = useExclusiveGestures(doubleTap, singleTap, hold);
  const gestures = useSimultaneousGestures(pan, pinch, taps);

  function layout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) onCanvasSize({ width, height });
  }

  function action(event: AccessibilityActionEvent) {
    props.actions.find((each) => each.name === event.nativeEvent.actionName)?.run();
  }

  return (
    <View onLayout={layout} style={{ flex: 1, overflow: "hidden", backgroundColor: colors.muted }} testID={MAP_TEST_IDS.canvas}>
      {/* The picture's stand-in, behind the map (whose one element hides what's inside it): its own busy indicator for a screen reader. */}
      {isArtLoading ? (
        <LoadingRegion label={MAP_MESSAGES.artLoading} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} testID={MAP_TEST_IDS.artLoading}>
          <Skeleton borderRadius={0} height="100%" width="100%" />
        </LoadingRegion>
      ) : null}
      <View
        accessibilityActions={props.actions.map(({ name, label }) => ({ name, label }))}
        accessibilityHint={MAP_MESSAGES.mapHint}
        accessibilityLabel={props.accessibilityLabel}
        accessibilityRole="image"
        accessibilityState={{ busy: isArtLoading }}
        accessible
        onAccessibilityAction={action}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      >
        {frame ? (
          <Animated.View
            pointerEvents="none"
            style={[{ position: "absolute", left: (frame.width - frame.frameWidth) / 2, top: (frame.height - frame.frameHeight) / 2, width: frame.frameWidth, height: frame.frameHeight }, animatedStyle]}
          >
            {artFailed ? null : (
              <Image
                key={artKey}
                cachePolicy="memory-disk"
                onError={() => setFailedArt(artKey)}
                onLoad={() => setLoadedArt(artKey)}
                source={{ uri: mapArtUrl(map.id) }}
                style={{ position: "absolute", width: "100%", height: "100%" }}
                testID={MAP_TEST_IDS.art}
              />
            )}
            <Svg height="100%" viewBox={`0 0 ${MAP_W} ${MAP_H}`} width="100%">
              {artFailed ? <MapGridLines perPixel={perPixel} /> : null}
              <MapZoneNames labels={labels} perPixel={perPixel} textScale={textScale} />
              {drawing ? <RouteLegsLayer drawing={drawing} perPixel={perPixel} /> : null}
              <MapPins destination={destination} perPixel={perPixel} pins={pins} selectedId={props.selectedId} selectedName={props.selectedName} textScale={textScale} you={you} />
              {drawing ? <RouteEndsLayer drawing={drawing} perPixel={perPixel} textScale={textScale} /> : null}
            </Svg>
          </Animated.View>
        ) : null}
      </View>
      <GestureHandlerRootView style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: MAP_CANVAS.backSwipeEdge }}>
        <GestureDetector gesture={gestures}>
          <View collapsable={false} style={{ flex: 1 }} testID={MAP_TEST_IDS.gestures} />
        </GestureDetector>
      </GestureHandlerRootView>
      {artFailed ? <MapArtFailed onRetry={() => setAttempt((n) => n + 1)} /> : null}
    </View>
  );
}
