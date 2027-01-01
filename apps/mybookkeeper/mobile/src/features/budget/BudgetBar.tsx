import { BUDGET_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/budgetMessages";
import { ProgressBar } from "@platform/mobile";
import { View } from "react-native";

interface BudgetBarProps {
  /** Whole percent of the budget spent; the bar stops at full. */
  percent: number;
  isOver: boolean;
  /** What it measures, e.g. a category's name. */
  name: string;
}

/** How much of a budget is spent. Over budget turns it red, but the words beside it say so too, so a screen reader skips the bar. */
export default function BudgetBar({ percent, isOver, name }: BudgetBarProps) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="budget-bar">
      <ProgressBar accessibilityLabel={MSG.progressLabel(name)} completed={percent} total={100} tone={isOver ? "danger" : "primary"} valueText={`${percent}%`} />
    </View>
  );
}
