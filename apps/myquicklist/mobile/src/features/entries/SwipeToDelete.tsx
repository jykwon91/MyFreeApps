import { useCallback, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { SWIPE_ACTION_WIDTH } from "../../constants/swipe";
import SwipeDeleteAction from "./SwipeDeleteAction";

interface SwipeToDeleteProps {
  /** False for a note the server doesn't have yet. */
  enabled: boolean;
  onDelete: () => void;
  children: ReactNode;
}

/**
 * Swipe a row left to delete it, with no confirm: the app offers Undo
 * instead. Released most of the way across, it deletes; released short of
 * that, the red Delete stays showing to tap (or to swipe back). The line is
 * watched on the UI thread as the finger moves, so the release is judged
 * where it happened, not after the row springs back. The row's
 * accessibility actions do the same, so the swipe is never the only way.
 */
export default function SwipeToDelete({ enabled, onDelete, children }: SwipeToDeleteProps) {
  const [rowWidth, setRowWidth] = useState(0);
  const isPastFull = useRef(false);
  const methods = useRef<SwipeableMethods | null>(null);
  const onFullSwipeChange = useCallback((isFull: boolean) => {
    isPastFull.current = isFull;
  }, []);

  function released(): void {
    if (!isPastFull.current) return;
    isPastFull.current = false;
    onDelete();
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
        renderRightActions={(_progress, drag) => (
          <SwipeDeleteAction drag={drag} onFullSwipeChange={onFullSwipeChange} onPress={tapped} rowWidth={rowWidth} />
        )}
        rightThreshold={SWIPE_ACTION_WIDTH / 2}
      >
        {children}
      </ReanimatedSwipeable>
    </View>
  );
}
