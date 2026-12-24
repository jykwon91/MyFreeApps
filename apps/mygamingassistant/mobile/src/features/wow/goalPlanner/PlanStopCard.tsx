import { legLineText, stopDetailText } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import { routeThereHref } from "@mygamingassistant/api-client/wow/lib/goalPlanner/routeThereHref";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import type { OrderedStop } from "@mygamingassistant/api-client/wow/types/goalPlanner/orderedStop";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useLargeText, useTheme } from "@platform/mobile";
import Footprints from "lucide-react-native/icons/footprints";
import { Text, View } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_NOTE_ICON_SIZE, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import MapLink from "../shared/MapLink";
import PlanStopIcon from "./PlanStopIcon";
import PlanTaughtList from "./PlanTaughtList";

interface PlanStopCardProps {
  ordered: OrderedStop;
  /** Its place in the whole route, from 1. */
  number: number;
  faction: PlayerFaction;
}

/** One stop on the route: how you get there, what to do, who and where, and Route there, which opens the World Map's directions to it. */
export default function PlanStopCard({ ordered, number, faction }: PlanStopCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isLarge = useLargeText();
  const { stop, option, leg } = ordered;
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOAL_PLANNER_TEST_IDS.stop}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Footprints color={colors.mutedForeground} size={GOAL_PLANNER_NOTE_ICON_SIZE} />
        </View>
        <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>{legLineText(leg)}</Text>
      </View>
      <View style={{ flexDirection: isLarge ? "column" : "row", gap: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
          <Text style={{ minWidth: spacing.xl, textAlign: isLarge ? "left" : "right", fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>{GOAL_PLANNER_MESSAGES.stopNumber(number)}</Text>
          <PlanStopIcon stop={stop} />
        </View>
        <View style={{ flex: isLarge ? undefined : 1, gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }} testID={GOAL_PLANNER_TEST_IDS.stopTitle}>
            {stop.title}
          </Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {option.name}
            <Text style={{ color: colors.mutedForeground }}>{` · ${option.where}`}</Text>
          </Text>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{stopDetailText(stop)}</Text>
          <PlanTaughtList recipes={stop.teaches} />
        </View>
      </View>
      <View testID={GOAL_PLANNER_TEST_IDS.stopMap}>
        <MapLink href={routeThereHref(ordered.to, ordered.from, faction)} label={GOAL_PLANNER_TEXT.routeThere} name={`${stop.title}, ${option.name}`} />
      </View>
    </View>
  );
}
