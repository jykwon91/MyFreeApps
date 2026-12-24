import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useGoalPlan } from "@mygamingassistant/api-client/wow/hooks/useGoalPlan";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useGoalPlannerGoals } from "@mygamingassistant/api-client/wow/hooks/useGoalPlannerGoals";
import { useRecipeBook } from "@mygamingassistant/api-client/wow/hooks/useRecipeBook";
import { planSummary, planSummaryLine } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planSummary";
import { useTheme } from "@platform/mobile";
import { useContext, useRef, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { useGoalPlannerAnnouncement } from "../../../hooks/useGoalPlannerAnnouncement";
import { useGoalPlannerChanges } from "../../../hooks/useGoalPlannerChanges";
import { useKeptGoalPlan } from "../../../hooks/useKeptGoalPlan";
import FactionSwitch from "../shared/FactionSwitch";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import UseCharacterReset from "../shared/UseCharacterReset";
import GoalLinkNote from "./GoalLinkNote";
import GoalPlanStrip from "./GoalPlanStrip";
import GoalPlanStripSkeleton from "./GoalPlanStripSkeleton";
import GoalRouteSection from "./GoalRouteSection";
import ProfessionGoalsSection from "./ProfessionGoalsSection";
import RecipeGoalsSection from "./RecipeGoalsSection";

/** What is inside the scroll, so it can reach the scroll's "bring this into view". */
export default function GoalPlannerBody() {
  const { colors, spacing, fontSize } = useTheme();
  const scrollBack = useContext(ScrollBackContext);
  const routeRef = useRef<ComponentRef<typeof View>>(null);
  const characterDefault = useCharacterReset();
  const book = useRecipeBook();
  const state = useGoalPlannerGoals();
  const [{ faction }] = usePlayerSettings();
  const { change, edits } = useGoalPlannerChanges(state, faction);
  const { goals } = state;
  const kept = useKeptGoalPlan(useGoalPlan(goals, book));
  const hasGoals = goals.professions.length > 0 || goals.recipes.length > 0;
  const ready = hasGoals && kept.state.status === LOAD_STATUS.ready ? kept.state : null;
  const summary = ready ? planSummaryLine(planSummary(ready.plan, ready.withoutPrices)) : null;
  // Settled: a plan for the goals as they are now on screen and no newer one coming; with no goals left there is nothing to total.
  const settled = hasGoals ? (kept.isUpdating || !ready?.isCurrent ? null : summary) : "";
  useGoalPlannerAnnouncement(change, settled);

  return (
    <>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOAL_PLANNER_TEXT.subtitle}</Text>
      <View style={{ gap: spacing.md }}>
        <FactionSwitch />
        <UseCharacterReset state={characterDefault} />
      </View>
      <GoalLinkNote />
      <ProfessionGoalsSection edits={edits} goals={goals} />
      <RecipeGoalsSection book={book} chosen={goals.recipes} edits={edits} />
      {summary ? <GoalPlanStrip onPress={() => routeRef.current && scrollBack(routeRef.current)} summary={summary} /> : null}
      {hasGoals && kept.state.status === LOAD_STATUS.loading ? <GoalPlanStripSkeleton /> : null}
      <GoalRouteSection containerRef={routeRef} faction={faction} hasGoals={hasGoals} isUpdating={kept.isUpdating} state={kept.state} />
    </>
  );
}
