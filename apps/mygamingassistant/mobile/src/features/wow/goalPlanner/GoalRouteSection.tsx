import { GOAL_PLANNER_TEXT } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerText";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { GoalPlanState } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlanState";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import type { ComponentRef, Ref } from "react";
import { Text, View } from "react-native";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import PlainNote from "../shared/PlainNote";
import SectionCard from "../shared/SectionCard";
import GoalPlanResult from "./GoalPlanResult";
import GoalPlanSkeleton from "./GoalPlanSkeleton";

interface GoalRouteSectionProps {
  hasGoals: boolean;
  /** The player's faction now: every stop's "Route there" link plans as it. A plan kept on screen while an update runs may have been worked out for the previous faction, so its links already carry the new one. */
  faction: PlayerFaction;
  state: GoalPlanState;
  /** A plan from before the last edit is on screen while the new one is worked out. */
  isUpdating: boolean;
  /** The section's box, for scrolling it into view. */
  containerRef?: Ref<ComponentRef<typeof View>>;
}

/** "Your route": a prompt with no goals, the outline on the first load, a retry if a file failed, then the plan (kept, with a note, while an edit is worked out). */
export default function GoalRouteSection({ hasGoals, faction, state, isUpdating, containerRef }: GoalRouteSectionProps) {
  const { colors, fontSize } = useTheme();
  useAnnouncement(hasGoals && isUpdating ? GOAL_PLANNER_MESSAGES.updating : undefined, "polite");
  return (
    <View collapsable={false} ref={containerRef} testID={GOAL_PLANNER_TEST_IDS.route}>
      <SectionCard title={GOAL_PLANNER_TEXT.planHeading}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOAL_PLANNER_TEXT.startPrompt}</Text>
        {!hasGoals ? <PlainNote testID={GOAL_PLANNER_TEST_IDS.empty} text={GOAL_PLANNER_TEXT.empty} /> : null}
        {hasGoals && state.status === LOAD_STATUS.loading ? <GoalPlanSkeleton /> : null}
        {hasGoals && state.status === LOAD_STATUS.error ? (
          <View testID={GOAL_PLANNER_TEST_IDS.error}>
            <SectionError
              isRetrying={state.retrying}
              message={GOAL_PLANNER_TEXT.loadError}
              onRetry={state.retry}
              retryLabel={GOAL_PLANNER_MESSAGES.retry}
              retryingLabel={GOAL_PLANNER_MESSAGES.retrying}
            />
          </View>
        ) : null}
        {hasGoals && isUpdating ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={GOAL_PLANNER_TEST_IDS.updating}>
            {GOAL_PLANNER_MESSAGES.updating}
          </Text>
        ) : null}
        {hasGoals && state.status === LOAD_STATUS.ready ? <GoalPlanResult faction={faction} plan={state.plan} withoutPrices={state.withoutPrices} /> : null}
      </SectionCard>
    </View>
  );
}
