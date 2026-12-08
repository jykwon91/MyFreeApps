import { FACTION_NAME } from "../../data/factionNames";
import { QUESTS_COPY } from "../../data/quests/questsCopy";
import type { QuestFilter } from "../../types/quests/questFilter";
import type { QuestFilterChip } from "../../types/quests/questFilterChip";
import { orderedRange } from "../filters/orderedRange";
import { levelRangeLabel } from "../filters/levelRangeLabel";

/**
 * The quest filters in the Filters sheet that are on, in words: the chips and the Filters button's count both read this one list.
 * The zone has its own row, and the search words their own field, so neither is here.
 */
export function questFilterChips(filter: QuestFilter): QuestFilterChip[] {
  const chips: QuestFilterChip[] = [];
  if (filter.side !== null) chips.push({ key: "side", label: FACTION_NAME[filter.side], clears: { side: null } });
  const { low, high } = orderedRange(filter.minLevel, filter.maxLevel);
  if (low !== null || high !== null) chips.push({ key: "level", label: levelRangeLabel(low, high), clears: { minLevel: null, maxLevel: null } });
  if (filter.isNew) chips.push({ key: "isNew", label: QUESTS_COPY.newInForever, clears: { isNew: false } });
  if (filter.seenInGame) chips.push({ key: "seenInGame", label: QUESTS_COPY.seenInGame, clears: { seenInGame: false } });
  return chips;
}
