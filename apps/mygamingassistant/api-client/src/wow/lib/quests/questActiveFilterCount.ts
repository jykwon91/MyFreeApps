import type { QuestFilter } from "../../types/quests/questFilter";
import { questFilterChips } from "./questFilterChips";

/** How many filters are on, as the Filters button says: the zone, plus each filter the Filters list names (a level range counts once). */
export function questActiveFilterCount(filter: QuestFilter): number {
  return questFilterChips(filter).length + (filter.zoneId !== null ? 1 : 0);
}
