import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import type { PlanPhase } from "@mygamingassistant/api-client/wow/types/goalPlanner/planPhase";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import PhaseCraftRow from "./PhaseCraftRow";
import PlanStopCard from "./PlanStopCard";

interface GoalPlanPhaseProps {
  phase: PlanPhase;
  /** How many stops came before this trip, so the numbers run through the whole route. */
  firstNumber: number;
  faction: PlayerFaction;
}

/** One trip: its stops in travel order, then the crafting until the next trip. */
export default function GoalPlanPhase({ phase, firstNumber, faction }: GoalPlanPhaseProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }} testID={GOAL_PLANNER_TEST_IDS.phase}>
      <View>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {phase.title}
        </Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{phase.when}</Text>
      </View>
      {phase.stops.map((ordered, index) => (
        <PlanStopCard faction={faction} key={ordered.stop.id} number={firstNumber + index} ordered={ordered} />
      ))}
      {phase.crafting.length > 0 ? (
        <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{GOAL_PLANNER_TEXT.craftingHeading}</Text>
          {phase.crafting.map((row) => (
            <PhaseCraftRow key={`${row.profession}-${row.from}-${row.name}`} row={row} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
