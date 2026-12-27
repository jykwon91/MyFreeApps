import type { MapViewport } from "@mygamingassistant/api-client/wow/types/mapViewport";
import { useEffect } from "react";
import { useExclusiveGestures, useLongPressGesture, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { MapFrame } from "../types/MapFrame";
import type { PictureGestureIds } from "../types/PictureGestureIds";
import type { PictureLongPress } from "../types/PictureLongPress";
import type { ScreenPoint } from "../types/ScreenPoint";
import { doubleTapView, panBy, pictureTransform, zoomAbout } from "../utils/worldMapScreen";

interface PictureGesturesOptions {
  frame: MapFrame | null;
  view: MapViewport;
  maxScale: number;
  onViewChange: (view: MapViewport) => void;
  /** How much a double tap zooms in by. */
  doubleTapFactor: number;
  /** How far the gestures' area starts right of the canvas's left edge (a strip left to the system's swipe back). */
  gestureOffsetX: number;
  ids: PictureGestureIds;
  onTap: (at: ScreenPoint) => void;
  longPress?: PictureLongPress;
}

/**
 * The fingers on a picture fitted in a canvas: pinch and drag together move the picture under them (on the UI thread)
 * and hand the view they end on to `onViewChange`; a double tap zooms in about the tap (or back out from the deepest
 * zoom); a single tap and an optional long press report the canvas point. Returns the gesture to put on the picture's
 * gesture area, and the style that moves the picture.
 */
export function usePictureGestures({ frame, view, maxScale, onViewChange, doubleTapFactor, gestureOffsetX, ids, onTap, longPress }: PictureGesturesOptions) {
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

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }, { translateY: translateY.get() }, { scale: scale.get() }],
  }));

  /** A gesture's point, from the gesture area to the canvas. */
  const onCanvas = (x: number, y: number): ScreenPoint => {
    "worklet";
    return { x: x + gestureOffsetX, y };
  };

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
    testID: ids.pan,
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
      show(panBy(onFrame, live.get(), event.translationX - last.x, event.translationY - last.y, maxScale), onFrame);
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onViewChange, live.get());
    },
  });
  const pinch = usePinchGesture({
    testID: ids.pinch,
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
      show(zoomAbout(onFrame, live.get(), factor, onCanvas(event.focalX, event.focalY), maxScale), onFrame);
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(onViewChange, live.get());
    },
  });
  const singleTap = useTapGesture({ runOnJS: true, testID: ids.tap, onActivate: (event) => onTap(onCanvas(event.x, event.y)) });
  const doubleTap = useTapGesture({
    runOnJS: true,
    numberOfTaps: 2,
    testID: ids.doubleTap,
    onActivate: (event) => {
      if (frame) onViewChange(doubleTapView(frame, view, onCanvas(event.x, event.y), doubleTapFactor, maxScale));
    },
  });
  const hold = useLongPressGesture({
    runOnJS: true,
    enabled: Boolean(longPress),
    minDuration: longPress?.minDuration,
    testID: ids.longPress,
    onActivate: (event) => longPress?.onLongPress(onCanvas(event.x, event.y)),
  });
  const taps = useExclusiveGestures(doubleTap, singleTap, hold);
  const gesture = useSimultaneousGestures(pan, pinch, taps);
  return { gesture, animatedStyle };
}
