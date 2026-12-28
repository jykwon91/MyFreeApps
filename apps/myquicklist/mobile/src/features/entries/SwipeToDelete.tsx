import { useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import type { SharedValue } from "react-native-reanimated";
import { SWIPE_ACTION_WIDTH } from "../../constants/swipe";
import { isFullSwipe } from "../../utils/isFullSwipe";
import SwipeDeleteAction from "./SwipeDeleteAction";

interface SwipeToDeleteProps {
  /** False for a note the server doesn't have yet. */
  enabled: boolean;
  onDelete: () => void;
  children: ReactNode;
}

/**
 * Swipe a row left to delete it, with no confirm: the app offers Undo
 * instead. A swipe most of the way across deletes on release; a shorter one
 * leaves the red Delete showing to tap (or to swipe back). The row's
 * accessibility actions do the same, so the swipe is never the only way.
 */
export default function SwipeToDelete({ enabled, onDelete, children }: SwipeToDeleteProps) {
  const [rowWidth, setRowWidth] = useState(0);
  const translation = useRef<SharedValue<number> | null>(null);
  const methods = useRef<SwipeableMethods | null>(null);

  function released(): void {
    // Read as the release starts its animation, before the row springs to the open width.
    const distance = -(translation.current?.get() ?? 0);
    if (isFullSwipe(distance, rowWidth)) onDelete();
  }

  function tapped(): void {
    methods.current?.close();
    onDelete();
  }

  return (
    <View onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}>
      <ReanimatedSwipeable
        enabled={enabled}
        friction={1}
        onSwipeableWillOpen={released}
        overshootRight
        ref={methods}
        renderRightActions={(_progress, drag) => {
          translation.current = drag;
          return <SwipeDeleteAction onPress={tapped} />;
        }}
        rightThreshold={SWIPE_ACTION_WIDTH / 2}
      >
        {children}
      </ReanimatedSwipeable>
    </View>
  );
}
