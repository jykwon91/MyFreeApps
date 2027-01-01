import type { MapZone } from "@mygamingassistant/api-client/types/game";
import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import { FULL_VIEW } from "@mygamingassistant/api-client/wow/worldMap/mapViewport";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import Maximize from "lucide-react-native/icons/maximize";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { useMemo, useState } from "react";
import { type AccessibilityActionEvent, type LayoutChangeEvent, View } from "react-native";
import { GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import Svg from "react-native-svg";
import {
  MINIMAP_BUTTON_ZOOM_FACTOR,
  MINIMAP_DOUBLE_TAP_FACTOR,
  MINIMAP_GESTURE_IDS,
  MINIMAP_MAX_SCALE,
  MINIMAP_MESSAGES,
  MINIMAP_PIN,
  MINIMAP_TEST_IDS,
  MINIMAP_VIEW_BOX,
} from "../../constants/minimap";
import { usePictureGestures } from "../../hooks/usePictureGestures";
import type { MinimapPin } from "../../types/MinimapPin";
import type { MinimapPinsView } from "../../types/MinimapPinsView";
import type { ScreenPoint } from "../../types/ScreenPoint";
import { minimapFrame } from "../../utils/minimapFrame";
import { buildPins, clusterPins } from "../../utils/minimapPins";
import { minimapTapResult } from "../../utils/minimapTapResult";
import { isAtFit, isAtMaxZoom, zoomAboutCentre } from "../../utils/worldMapScreen";
import MapIconButton from "../wow/worldMap/MapIconButton";
import MinimapPinsLayer from "./MinimapPinsLayer";
import MinimapZonesLayer from "./MinimapZonesLayer";

interface MinimapCanvasProps {
  mapName: string;
  url: string;
  pins: MinimapPinsView;
  /** Bumped on each retry, so the picture is asked for again. */
  attempt: number;
  onPictureFailed: () => void;
  onOpenLineup: (lineupId: string) => void;
  onOpenCluster: (pins: readonly MinimapPin[]) => void;
  /** A tap on the picture that landed on nothing. */
  onTapNothing: () => void;
  onToggleZone: (zone: MapZone) => void;
}

/**
 * The map's picture full size, zoomed and moved with the fingers (pinch and drag, double-tap to zoom in), with its
 * zones shaded by how many lineups each has and a pin for where each lineup is thrown from or lands. A tap lands on
 * the nearest pin or badge within reach, else on the zone under it. For a screen reader the picture is one element
 * with zoom actions; the board's list has every lineup.
 */
export default function MinimapCanvas({ mapName, url, pins, attempt, onPictureFailed, onOpenLineup, onOpenCluster, onTapNothing, onToggleZone }: MinimapCanvasProps) {
  const { colors, spacing } = useTheme();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [view, setView] = useState<MapViewport>(FULL_VIEW);
  const frame = useMemo(() => (size ? minimapFrame(size.width, size.height) : null), [size]);
  const pictureWidth = frame ? frame.frameWidth * view.scale : 0;
  const unitsPerPoint = pictureWidth > 0 ? MINIMAP_VIEW_BOX / pictureWidth : 1;
  const clusters = useMemo(
    () => (frame && pins.pinMode ? clusterPins(buildPins(pins.lineups, pins.pinMode), MINIMAP_PIN.clusterSpacing / pictureWidth) : []),
    [frame, pins.lineups, pins.pinMode, pictureWidth],
  );

  function tap(at: ScreenPoint) {
    if (!frame) return;
    const result = minimapTapResult(clusters, pins.zones, frame, view, at);
    if (result.kind === "pin") onOpenLineup(result.lineupId);
    else if (result.kind === "cluster") onOpenCluster(result.pins);
    else if (result.kind === "zone") onToggleZone(result.zone);
    else onTapNothing();
  }

  const { gesture, animatedStyle } = usePictureGestures({
    frame,
    view,
    maxScale: MINIMAP_MAX_SCALE,
    onViewChange: setView,
    doubleTapFactor: MINIMAP_DOUBLE_TAP_FACTOR,
    gestureOffsetX: 0,
    ids: MINIMAP_GESTURE_IDS,
    onTap: tap,
  });

  const zoomBy = (factor: number) => frame && setView(zoomAboutCentre(frame, view, factor, MINIMAP_MAX_SCALE));
  const zoomIn = () => zoomBy(MINIMAP_BUTTON_ZOOM_FACTOR);
  const zoomOut = () => zoomBy(1 / MINIMAP_BUTTON_ZOOM_FACTOR);
  const fit = () => setView(FULL_VIEW);

  function layout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ width, height });
  }

  function action(event: AccessibilityActionEvent) {
    if (event.nativeEvent.actionName === "increment") zoomIn();
    else if (event.nativeEvent.actionName === "decrement") zoomOut();
  }

  return (
    <View onLayout={layout} style={{ flex: 1, overflow: "hidden", backgroundColor: colors.muted }} testID={MINIMAP_TEST_IDS.canvas}>
      <View
        accessibilityActions={[
          { name: "increment", label: MINIMAP_MESSAGES.zoomIn },
          { name: "decrement", label: MINIMAP_MESSAGES.zoomOut },
        ]}
        accessibilityHint={MINIMAP_MESSAGES.canvasHint}
        accessibilityLabel={`${mapName} minimap`}
        accessibilityRole="image"
        accessible
        onAccessibilityAction={action}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      >
        {frame ? (
          <Animated.View
            pointerEvents="none"
            style={[
              { position: "absolute", left: (frame.width - frame.frameWidth) / 2, top: (frame.height - frame.frameHeight) / 2, width: frame.frameWidth, height: frame.frameHeight },
              animatedStyle,
            ]}
          >
            <Image
              key={attempt}
              cachePolicy="memory-disk"
              contentFit="cover"
              onError={onPictureFailed}
              source={{ uri: url }}
              style={{ position: "absolute", width: "100%", height: "100%" }}
              testID={MINIMAP_TEST_IDS.image}
            />
            <Svg height="100%" viewBox={`0 0 ${MINIMAP_VIEW_BOX} ${MINIMAP_VIEW_BOX}`} width="100%">
              <MinimapZonesLayer activeZoneSlug={pins.activeZoneSlug} density={pins.density} unitsPerPoint={unitsPerPoint} zones={pins.zones} />
              <MinimapPinsLayer clusters={clusters} focusedLineupId={pins.focusedLineupId} unitsPerPoint={unitsPerPoint} />
            </Svg>
          </Animated.View>
        ) : null}
      </View>
      <GestureHandlerRootView style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
        <GestureDetector gesture={gesture}>
          <View collapsable={false} style={{ flex: 1 }} testID={MINIMAP_TEST_IDS.gestures} />
        </GestureDetector>
      </GestureHandlerRootView>
      <View style={{ position: "absolute", right: spacing.sm, top: spacing.sm, gap: spacing.xs }}>
        <MapIconButton disabled={isAtMaxZoom(view, MINIMAP_MAX_SCALE)} icon={Plus} label={MINIMAP_MESSAGES.zoomIn} onPress={zoomIn} />
        <MapIconButton disabled={isAtFit(view)} icon={Minus} label={MINIMAP_MESSAGES.zoomOut} onPress={zoomOut} />
        <MapIconButton disabled={isAtFit(view)} icon={Maximize} label={MINIMAP_MESSAGES.fit} onPress={fit} />
      </View>
    </View>
  );
}
