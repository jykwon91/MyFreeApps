import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { PLANNER_PROFESSION_LABELS } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { PlanShoppingLine } from "@mygamingassistant/api-client/wow/types/goalPlanner/planShoppingLine";

/** One material: how many, for which professions, and what they cost at today's prices. */
export default function GoalShoppingRow({ line }: { line: PlanShoppingLine }) {
  const professions = line.professions.map((p) => PLANNER_PROFESSION_LABELS[p]).join(", ");
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm" data-testid="plan-shopping-row">
      <GameIcon icon={itemIcon(line.id)} size={24} alt="" />
      <div className="min-w-0 flex-1">
        <p>
          {line.count !== null ? <span className="tabular-nums">{line.count}× </span> : null}
          {line.name}
        </p>
        <p className="text-xs text-muted-foreground">
          {professions}
          {line.makeWith ? ` · ${GOAL_PLANNER_TEXT.makeWith} ${PLANNER_PROFESSION_LABELS[line.makeWith]}` : ""}
        </p>
      </div>
      {line.total !== undefined ? <span className="shrink-0 tabular-nums">{formatCost(line.total)}</span> : null}
    </li>
  );
}
