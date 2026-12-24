import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** A section's heading on the raid screen. */
export default function RaidSectionHeading({ title }: { title: string }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.mutedForeground }}>
      {title}
    </Text>
  );
}
