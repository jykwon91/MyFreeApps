import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";
import { DONE_ROW_OPACITY, PROFESSIONS_TEST_IDS, ROW_STATE, type RowState } from "../../../constants/wowProfessions";

interface RouteRowFrameProps {
  state: RowState;
  testID?: string;
  children: ReactNode;
}

/** One card of the route: a rail of the primary colour on the row you are on, and the rows below your skill muted but readable. */
export default function RouteRowFrame({ state, testID = PROFESSIONS_TEST_IDS.row, children }: RouteRowFrameProps) {
  const { colors, spacing, radius } = useTheme();
  const isCurrent = state === ROW_STATE.current;
  return (
    <View
      accessibilityState={{ selected: isCurrent }}
      style={{
        gap: spacing.sm,
        padding: spacing.md,
        borderWidth: 1,
        borderLeftWidth: isCurrent ? 4 : 1,
        borderRadius: radius.md,
        borderColor: isCurrent ? colors.primary : colors.border,
        backgroundColor: colors.card,
        opacity: state === ROW_STATE.done ? DONE_ROW_OPACITY : 1,
      }}
      testID={isCurrent ? PROFESSIONS_TEST_IDS.current : testID}
    >
      {children}
    </View>
  );
}
