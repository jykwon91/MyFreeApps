import { questFilterChips } from "@mygamingassistant/api-client/wow/lib/quests/questFilterChips";
import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import { withChipKinds } from "./withChipKinds";

/**
 * The quest filters in the Filters sheet that are on, as the chips above the list. The chips and the Filters button's count both
 * read this one list, so they always agree; the zone has its own row.
 */
export function questFilterBarChips(filter: QuestFilter) {
  return withChipKinds(questFilterChips(filter));
}
