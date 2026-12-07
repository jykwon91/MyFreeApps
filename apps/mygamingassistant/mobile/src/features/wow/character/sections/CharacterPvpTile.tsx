import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface CharacterPvpTileProps {
  label: string;
  value: string;
  detail: string | null;
}

/** One of the PvP section's two headline numbers. */
export default function CharacterPvpTile({ label, value, detail }: CharacterPvpTileProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[label, value, detail].filter(Boolean).join(", ")}
      style={{ flexGrow: 1, flexBasis: "40%", gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }}
    >
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{label}</Text>
      <Text style={{ fontSize: fontSize.xl, fontWeight: "600", fontVariant: ["tabular-nums"], color: colors.foreground }}>{value}</Text>
      {detail ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{detail}</Text> : null}
    </View>
  );
}
