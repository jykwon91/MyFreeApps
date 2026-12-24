import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { craftRowIcon } from "@mygamingassistant/api-client/wow/lib/goalPlanner/craftRowIcon";
import { craftRowSubtitle } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planRowText";
import type { PlanCraftRow } from "@mygamingassistant/api-client/wow/types/goalPlanner/planCraftRow";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import PlanLineRow from "./PlanLineRow";

/** One stretch of crafting: what to make, from which skill to which, how many times and what it costs. */
export default function PhaseCraftRow({ row }: { row: PlanCraftRow }) {
  const { colors } = useTheme();
  const icons = useWowIconFileContext();
  return (
    <PlanLineRow
      amount={row.cost !== undefined ? formatCost(row.cost) : null}
      icon={icons ? craftRowIcon(row, icons) : null}
      kind="recipe"
      subtitle={craftRowSubtitle(row)}
      testID={GOAL_PLANNER_TEST_IDS.craftRow}
      title={
        <>
          {row.name}
          {row.crafts !== null ? <Text style={{ color: colors.mutedForeground }}>{` ×${row.crafts}`}</Text> : null}
        </>
      }
    />
  );
}
