import { GOAL_PLANNER_TEST_ID } from "../../../constants/wowGoalPlanner";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import WowIconFileProvider from "../shared/WowIconFileProvider";
import GoalPlannerBody from "./GoalPlannerBody";

/**
 * The website's /wow-forever/goal-planner page: the professions and recipes you want, worked into one ordered route (every trainer,
 * recipe and auction house stop in travel order, the crafting between them, one shopping list). The goals live in the route (`?g=`, `?r=`)
 * and are saved on the phone; the map link opens the World Map on the stop's place, as the app's map has no directions.
 */
export default function GoalPlannerScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  return (
    <WowFormScroll testID={GOAL_PLANNER_TEST_ID}>
      <WowIconFileProvider>
        <GoalPlannerBody />
      </WowIconFileProvider>
    </WowFormScroll>
  );
}
