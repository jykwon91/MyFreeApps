import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** The heading over a Macros list. */
export default function MacroViewHeading({ title }: { title: string }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
      {title}
    </Text>
  );
}
