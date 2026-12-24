import type { GameIconKind } from "@mygamingassistant/api-client/wow/types/icons/gameIconKind";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import { useLargeText, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { GOAL_PLANNER_ICON_SIZE } from "../../../constants/wowGoalPlanner";
import GameIcon from "../shared/GameIcon";

interface PlanLineRowProps {
  icon: WowIcon | null;
  kind: GameIconKind;
  /** The name, with anything that follows it in the muted colour (a count). */
  title: ReactNode;
  subtitle: string;
  /** What it costs, on the right (under the name at large text sizes); nothing when there is no price. */
  amount: string | null;
  testID: string;
}

/** One line of the plan's lists (a stretch of crafting, a material): an icon, a name and a line under it, and a cost that drops below the name at large text sizes. */
export default function PlanLineRow({ icon, kind, title, subtitle, amount, testID }: PlanLineRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLarge = useLargeText();
  return (
    <View style={{ flexDirection: isLarge ? "column" : "row", alignItems: isLarge ? "flex-start" : "center", gap: spacing.sm, paddingVertical: spacing.xs }} testID={testID}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
        <GameIcon icon={icon} kind={kind} size={GOAL_PLANNER_ICON_SIZE.row} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{title}</Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{subtitle}</Text>
        </View>
      </View>
      {amount !== null ? <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{amount}</Text> : null}
    </View>
  );
}
