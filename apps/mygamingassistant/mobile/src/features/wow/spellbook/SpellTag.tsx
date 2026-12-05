import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

/** A muted outlined word about a spell. A dashed outline marks what differs from Classic. */
export default function SpellTag({ label, isDashed = false }: { label: string; isDashed?: boolean }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderWidth: 1,
        borderStyle: isDashed ? "dashed" : "solid",
        borderRadius: radius.md,
        borderColor: isDashed ? colors.mutedForeground : colors.border,
      }}
    >
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{label}</Text>
    </View>
  );
}
