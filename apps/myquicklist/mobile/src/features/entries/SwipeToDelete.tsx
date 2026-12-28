import type { ReactNode } from "react";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { SWIPE_ACTION_WIDTH } from "../../constants/entryRow";
import SwipeDeleteAction from "./SwipeDeleteAction";

interface SwipeToDeleteProps {
  /** False for a note the server doesn't have yet. */
  enabled: boolean;
  onDelete: () => void;
  children: ReactNode;
}

/**
 * Swipe a row left to delete it, with no confirm: the screen offers Undo
 * instead. Swiping far enough deletes on release; a shorter swipe leaves the
 * red Delete showing to tap. The row's accessibility actions do the same, so
 * the swipe is never the only way.
 */
export default function SwipeToDelete({ enabled, onDelete, children }: SwipeToDeleteProps) {
  return (
    <ReanimatedSwipeable
      enabled={enabled}
      friction={1}
      onSwipeableOpen={onDelete}
      overshootRight={false}
      renderRightActions={() => <SwipeDeleteAction onPress={onDelete} />}
      rightThreshold={SWIPE_ACTION_WIDTH / 2}
    >
      {children}
    </ReanimatedSwipeable>
  );
}
