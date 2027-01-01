import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { shoppingLineSubtitle } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { PlanShoppingLine } from "@mygamingassistant/api-client/wow/types/goalPlanner/planShoppingLine";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import PlanLineRow from "./PlanLineRow";

/** One material: how many, for which professions, and what they cost at today's prices. */
export default function GoalShoppingRow({ line }: { line: PlanShoppingLine }) {
  const icons = useWowIconFileContext();
  return (
    <PlanLineRow
      amount={line.total !== undefined ? formatCost(line.total) : null}
      icon={icons ? itemIcon(line.id, icons) : null}
      kind="item"
      subtitle={shoppingLineSubtitle(line)}
      testID={GOAL_PLANNER_TEST_IDS.shoppingRow}
      title={`${line.count !== null ? `${line.count}× ` : ""}${line.name}`}
    />
  );
}
