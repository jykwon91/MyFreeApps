import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import type { GoalPlannerGoals } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlannerGoals";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "@platform/mobile";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import type { GoalPlannerEdits } from "../../../hooks/useGoalPlannerChanges";
import SectionCard from "../shared/SectionCard";
import ProfessionGoalCard from "./ProfessionGoalCard";
import ProfessionGoalPicker from "./ProfessionGoalPicker";

interface ProfessionGoalsSectionProps {
  goals: GoalPlannerGoals;
  edits: Pick<GoalPlannerEdits, "addProfession" | "removeProfession" | "setGoal">;
}

/** "Professions": a card for each one on the plan, then the ones that can still be added. */
export default function ProfessionGoalsSection({ goals, edits }: ProfessionGoalsSectionProps) {
  const { spacing } = useTheme();
  const chosen = useMemo(() => new Set(goals.professions.map((goal) => goal.profession)), [goals.professions]);
  return (
    <View testID={GOAL_PLANNER_TEST_IDS.professions}>
      <SectionCard title={GOAL_PLANNER_TEXT.professionsHeading}>
        <View style={{ gap: spacing.md }}>
          {goals.professions.map((goal) => (
            <ProfessionGoalCard
              goal={goal}
              key={goal.profession}
              onChange={(change) => edits.setGoal(goal.profession, change)}
              onRemove={() => edits.removeProfession(goal.profession)}
            />
          ))}
        </View>
        <ProfessionGoalPicker chosen={chosen} onAdd={edits.addProfession} />
      </SectionCard>
    </View>
  );
}
