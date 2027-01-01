import GoalPlanNotes from "@/games/wow-forever/components/goalPlanner/GoalPlanNotes";
import GoalPlanPhase from "@/games/wow-forever/components/goalPlanner/GoalPlanPhase";
import GoalPlanSummary from "@/games/wow-forever/components/goalPlanner/GoalPlanSummary";
import GoalShoppingList from "@/games/wow-forever/components/goalPlanner/GoalShoppingList";
import { phaseFirstNumbers } from "@mygamingassistant/api-client/wow/lib/goalPlanner/phaseFirstNumbers";
import type { GoalPlan } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlan";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface GoalPlanResultProps {
  plan: GoalPlan;
  withoutPrices: boolean;
  faction: PlayerFaction;
}

/** The worked-out plan: totals, what to know, every trip in order, and the shopping list. */
export default function GoalPlanResult({ plan, withoutPrices, faction }: GoalPlanResultProps) {
  const firstNumbers = phaseFirstNumbers(plan.phases);
  return (
    <div className="space-y-4" data-testid="goal-plan">
      <GoalPlanSummary plan={plan} withoutPrices={withoutPrices} />
      <GoalPlanNotes notes={plan.notes} />
      {plan.phases.map((phase, i) => (
        <GoalPlanPhase key={phase.index} phase={phase} firstNumber={firstNumbers[i]} faction={faction} />
      ))}
      <GoalShoppingList lines={plan.shopping} />
    </div>
  );
}
