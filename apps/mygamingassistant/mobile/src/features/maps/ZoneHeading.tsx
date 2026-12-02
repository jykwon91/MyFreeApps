import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** The heading over the lineups that land in one zone, with how many there are. */
export default function ZoneHeading({ name, count }: { name: string; count: number }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={{ paddingTop: spacing.lg, paddingBottom: spacing.xs, fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground, backgroundColor: colors.background }}
    >
      {`${name} (${count})`}
    </Text>
  );
}
