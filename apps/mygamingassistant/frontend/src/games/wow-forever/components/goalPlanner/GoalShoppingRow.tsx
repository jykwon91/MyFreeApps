import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { shoppingLineSubtitle } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import type { PlanShoppingLine } from "@mygamingassistant/api-client/wow/types/goalPlanner/planShoppingLine";

/** One material: how many, for which professions, and what they cost at today's prices. */
export default function GoalShoppingRow({ line }: { line: PlanShoppingLine }) {
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm" data-testid="plan-shopping-row">
      <GameIcon icon={itemIcon(line.id)} size={24} alt="" />
      <div className="min-w-0 flex-1">
        <p>
          {line.count !== null ? <span className="tabular-nums">{line.count}× </span> : null}
          {line.name}
        </p>
        <p className="text-xs text-muted-foreground">
          {shoppingLineSubtitle(line)}
        </p>
      </div>
      {line.total !== undefined ? <span className="shrink-0 tabular-nums">{formatCost(line.total)}</span> : null}
    </li>
  );
}
