import { GOALS_PARAM, RECIPES_PARAM } from "@mygamingassistant/api-client/wow/data/goalPlanner/goalPlannerConfig";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { ignoredGoalParts } from "@mygamingassistant/api-client/wow/lib/goalPlanner/ignoredGoalParts";
import { GOAL_PLANNER_MESSAGES, GOAL_PLANNER_TEST_IDS } from "../../../constants/wowGoalPlanner";
import PlainNote from "../shared/PlainNote";

/** Says so when the link opened here had profession goals or recipes the planner couldn't read, which it leaves out. Nothing for a link that reads whole, or for none. */
export default function GoalLinkNote() {
  const [params] = useWowSearchParams();
  const { professions, recipes } = ignoredGoalParts(params.get(GOALS_PARAM), params.get(RECIPES_PARAM));
  if (professions === 0 && recipes === 0) return null;
  return <PlainNote testID={GOAL_PLANNER_TEST_IDS.linkNote} text={GOAL_PLANNER_MESSAGES.linkIgnored(professions, recipes)} />;
}
