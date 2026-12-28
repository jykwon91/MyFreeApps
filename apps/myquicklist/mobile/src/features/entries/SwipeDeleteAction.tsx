import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { Pressable, Text } from "react-native";
import { SWIPE_ACTION_WIDTH } from "../../constants/entryRow";
import { TEST_IDS } from "../../constants/testIds";

interface SwipeDeleteActionProps {
  onPress: () => void;
}

/** The red Delete a swiped row shows behind it. */
export default function SwipeDeleteAction({ onPress }: SwipeDeleteActionProps) {
  const { colors, fontSize } = useTheme();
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
