import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { Pressable, Text } from "react-native";
import { useAnimatedReaction, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { SWIPE_ACTION_WIDTH } from "../../constants/swipe";
import { TEST_IDS } from "../../constants/testIds";
import { isFullSwipe } from "../../utils/isFullSwipe";

interface SwipeDeleteActionProps {
  /** How far the row is dragged, from the swipeable (negative to the left). */
  drag: SharedValue<number>;
  rowWidth: number;
  /** Told, from the UI thread, each time the drag crosses the full-swipe line, either way. */
  onFullSwipeChange: (isFull: boolean) => void;
  onPress: () => void;
}

/** The red Delete a swiped row shows behind it. It also watches the drag, so the row knows at release whether it went all the way. */
export default function SwipeDeleteAction({ drag, rowWidth, onFullSwipeChange, onPress }: SwipeDeleteActionProps) {
  const { colors, fontSize } = useTheme();
  useAnimatedReaction(
    () => isFullSwipe(-drag.get(), rowWidth),
    (isFull, wasFull) => {
      if (isFull !== wasFull) scheduleOnRN(onFullSwipeChange, isFull);
    },
    [rowWidth, onFullSwipeChange],
  );
  return (
    <Pressable
      accessibilityLabel={ENTRY_COPY.swipeDeleteLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={{ width: SWIPE_ACTION_WIDTH, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", backgroundColor: colors.destructive }}
      testID={TEST_IDS.swipeDelete}
    >
      <Text style={{ color: colors.destructiveForeground, fontSize: fontSize.sm, fontWeight: "600" }}>{ENTRY_COPY.deleteNow}</Text>
    </Pressable>
  );
}
