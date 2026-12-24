import { itemIcon, professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { PlanStop } from "@mygamingassistant/api-client/wow/types/goalPlanner/planStop";
import Coins from "lucide-react-native/icons/coins";
import { GOAL_PLANNER_ICON_SIZE } from "../../../constants/wowGoalPlanner";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

/** A stop's picture: the recipe or book it's for, else its profession; the auction house gets coins. */
export default function PlanStopIcon({ stop }: { stop: PlanStop }) {
  const icons = useWowIconFileContext();
  if (stop.itemId !== null) return <GameIcon icon={icons ? itemIcon(stop.itemId, icons) : null} kind="item" size={GOAL_PLANNER_ICON_SIZE.profession} />;
  if (stop.profession !== null) return <GameIcon icon={icons ? professionIcon(stop.profession, icons) : null} kind="profession" size={GOAL_PLANNER_ICON_SIZE.profession} />;
  return <GameIcon glyph={Coins} icon={null} size={GOAL_PLANNER_ICON_SIZE.profession} />;
}
