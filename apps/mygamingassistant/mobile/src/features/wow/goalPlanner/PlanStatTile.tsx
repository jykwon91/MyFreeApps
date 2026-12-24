import { useTheme } from "@platform/mobile";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface PlanStatTileProps {
  icon: LucideIcon;
  title: string;
  value: string;
  detail: string;
  testID: string;
  /** A way to put right what the detail says went wrong. */
  action?: ReactNode;
}

/** One headline number of the plan: gold, travel time or crafts. */
export default function PlanStatTile({ icon: Icon, title, value, detail, testID, action }: PlanStatTileProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <Icon color={colors.mutedForeground} size={fontSize.sm} />
        <Text style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.mutedForeground }}>{title}</Text>
      </View>
      <Text style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>{value}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{detail}</Text>
      {action}
    </View>
  );
}
