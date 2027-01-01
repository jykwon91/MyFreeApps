import { useCallback, useEffect, useRef, type ComponentRef } from "react";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from "react-native";
import { SEGMENT_SCROLL_THROTTLE_MS } from "../constants/segmentScroll";
import { segmentScrollTarget } from "../utils/segmentScrollTarget";

interface Box {
  x: number;
  width: number;
}

/**
 * Keeps the selected segment of a row that scrolls sideways in view: once it and the row have been measured, and again whenever the
 * selection changes. A segment already fully showing doesn't move the row. Spread `scrollProps` on the ScrollView and
 * `measure(value)` on each segment's `onLayout`.
 */
export function useScrollSegmentIntoView(selected: string, margin: number) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const boxes = useRef(new Map<string, Box>());
  const view = useRef({ offset: 0, width: 0 });
  const content = useRef(0);
  const reveal = useCallback(() => {
    const box = boxes.current.get(selected);
    if (!box || view.current.width === 0) return;
    const x = segmentScrollTarget(box, view.current, content.current, margin);
    if (x === null) return;
    view.current.offset = x;
    scrollRef.current?.scrollTo({ x, animated: false });
  }, [selected, margin]);
  useEffect(reveal, [reveal]);

  const measure = useCallback(
    (value: string) => (event: LayoutChangeEvent) => {
      const { x, width } = event.nativeEvent.layout;
      boxes.current.set(value, { x, width });
      if (value === selected) reveal();
    },
    [selected, reveal],
  );
  const scrollProps = {
    ref: scrollRef,
    onLayout: (event: LayoutChangeEvent) => {
      view.current.width = event.nativeEvent.layout.width;
      reveal();
    },
    onContentSizeChange: (width: number) => {
      content.current = width;
      reveal();
    },
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      view.current.offset = event.nativeEvent.contentOffset.x;
    },
    scrollEventThrottle: SEGMENT_SCROLL_THROTTLE_MS,
  } as const;
  return { measure, scrollProps };
}
