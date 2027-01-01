import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { PersonCardFrameProps } from "../../types/PersonCardFrameProps";

/** The bordered card a person sits in, on the company screen and on the People screen. */
export default function PersonCardFrame({ testID, children }: PersonCardFrameProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.card }}
      testID={testID}
    >
      {children}
    </View>
  );
}
