import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { planSummary } from "@mygamingassistant/api-client/wow/lib/goalPlanner/planSummary";
import type { GoalPlan } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlan";
import { LoadingButton, useTheme } from "@platform/mobile";
import Coins from "lucide-react-native/icons/coins";
import Hammer from "lucide-react-native/icons/hammer";
import Route from "lucide-react-native/icons/route";
import { View } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import PlanStatTile from "./PlanStatTile";

interface GoalPlanSummaryProps {
  plan: GoalPlan;
  withoutPrices: boolean;
}

/** Gold, travel time and crafts for the whole plan, one to a row so they hold at the largest text. Without prices the gold says why, with a way to read them again. */
export default function GoalPlanSummary({ plan, withoutPrices }: GoalPlanSummaryProps) {
  const { spacing } = useTheme();
  const { retry } = useAuctionPrices();
  const summary = planSummary(plan, withoutPrices);
  return (
    <View style={{ gap: spacing.sm }} testID={GOAL_PLANNER_TEST_IDS.summary}>
      <PlanStatTile
        action={
          withoutPrices ? (
            <LoadingButton loadingText={GOAL_PLANNER_MESSAGES.pricesRetrying} onPress={retry} testID={GOAL_PLANNER_TEST_IDS.pricesRetry} variant="secondary">
              {GOAL_PLANNER_MESSAGES.pricesRetry}
            </LoadingButton>
          ) : undefined
        }
        detail={summary.gold.detail}
        icon={Coins}
        testID={GOAL_PLANNER_TEST_IDS.gold}
        title={GOAL_PLANNER_TEXT.goldTitle}
        value={summary.gold.value}
      />
      <PlanStatTile detail={summary.travel.detail} icon={Route} testID={GOAL_PLANNER_TEST_IDS.travel} title={GOAL_PLANNER_TEXT.travelTitle} value={summary.travel.value} />
      <PlanStatTile detail={summary.crafts.detail} icon={Hammer} testID={GOAL_PLANNER_TEST_IDS.crafts} title={GOAL_PLANNER_TEXT.craftsTitle} value={summary.crafts.value} />
    </View>
  );
}
