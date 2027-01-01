import { phaseFirstNumbers } from "@mygamingassistant/api-client/wow/lib/goalPlanner/phaseFirstNumbers";
import type { GoalPlan } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlan";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import GoalPlanNotes from "./GoalPlanNotes";
import GoalPlanPhase from "./GoalPlanPhase";
import GoalPlanSummary from "./GoalPlanSummary";
import GoalShoppingList from "./GoalShoppingList";

interface GoalPlanResultProps {
  plan: GoalPlan;
  withoutPrices: boolean;
  faction: PlayerFaction;
}

/** The worked-out plan: totals, what to know, every trip in order, and the shopping list. */
export default function GoalPlanResult({ plan, withoutPrices, faction }: GoalPlanResultProps) {
  const { spacing } = useTheme();
  const firstNumbers = phaseFirstNumbers(plan.phases);
  return (
    <View style={{ gap: spacing.lg }}>
      <GoalPlanSummary plan={plan} withoutPrices={withoutPrices} />
      <GoalPlanNotes notes={plan.notes} />
      {plan.phases.map((phase, index) => (
        <GoalPlanPhase faction={faction} firstNumber={firstNumbers[index]} key={phase.index} phase={phase} />
      ))}
      <GoalShoppingList lines={plan.shopping} />
    </View>
  );
}
