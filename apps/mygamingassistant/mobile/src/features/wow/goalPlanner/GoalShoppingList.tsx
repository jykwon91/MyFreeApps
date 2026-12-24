import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import type { PlanShoppingLine } from "@mygamingassistant/api-client/wow/types/goalPlanner/planShoppingLine";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import FoldingSection from "../shared/FoldingSection";
import GoalShoppingRow from "./GoalShoppingRow";

/** Every material for every profession on the plan, once each: open at first, folds away. */
export default function GoalShoppingList({ lines }: { lines: readonly PlanShoppingLine[] }) {
  const { colors, fontSize } = useTheme();
  return (
    <FoldingSection
      actionLabel={`${GOAL_PLANNER_TEXT.shoppingHeading}, ${lines.length}`}
      defaultOpen
      summary={lines.length ? GOAL_PLANNER_MESSAGES.shoppingCount(lines.length) : GOAL_PLANNER_TEXT.shoppingEmpty}
      testID={GOAL_PLANNER_TEST_IDS.shopping}
      title={GOAL_PLANNER_TEXT.shoppingHeading}
    >
      {lines.length ? lines.map((line) => <GoalShoppingRow key={line.id} line={line} />) : <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOAL_PLANNER_TEXT.shoppingEmpty}</Text>}
    </FoldingSection>
  );
}
