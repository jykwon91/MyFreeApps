import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { WOW_ICONS } from "@mygamingassistant/api-client/wow/data/icons/wowIconData";
import { craftRowIcon } from "@mygamingassistant/api-client/wow/lib/goalPlanner/craftRowIcon";
import { craftRowSubtitle } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import type { PlanCraftRow } from "@mygamingassistant/api-client/wow/types/goalPlanner/planCraftRow";

/** One stretch of crafting: what to make, from which skill to which, how many times and what it costs. */
export default function PhaseCraftRow({ row }: { row: PlanCraftRow }) {
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm" data-testid="plan-craft-row">
      <GameIcon icon={craftRowIcon(row, WOW_ICONS)} size={24} alt="" />
      <div className="min-w-0 flex-1">
        <p>
          {row.name}
          {row.crafts !== null ? <span className="text-muted-foreground"> ×{row.crafts}</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {craftRowSubtitle(row)}
        </p>
      </div>
      {row.cost !== undefined ? <span className="shrink-0 tabular-nums">{formatCost(row.cost)}</span> : null}
    </li>
  );
}
