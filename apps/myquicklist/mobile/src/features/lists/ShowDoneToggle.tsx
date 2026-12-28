import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { Pressable, Text } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface ShowDoneToggleProps {
  isShown: boolean;
  onToggle: () => void;
}

/** "Show done" / "Hide done" under a checklist's open notes. */
export default function ShowDoneToggle({ isShown, onToggle }: ShowDoneToggleProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: isShown }}
      onPress={onToggle}
      style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingHorizontal: spacing.lg, alignSelf: "flex-start" }}
      testID={TEST_IDS.showDone}
    >
      <Text style={{ color: colors.primary, fontSize: fontSize.sm, fontWeight: "600" }}>{isShown ? LISTS_COPY.hideDone : LISTS_COPY.showDone}</Text>
    </Pressable>
  );
}
