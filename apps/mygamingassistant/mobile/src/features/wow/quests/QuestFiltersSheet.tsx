import { QUEST_SIDE_OPTIONS, QUEST_SIDES } from "@mygamingassistant/api-client/wow/data/quests/questSides";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { clampInt } from "@mygamingassistant/api-client/wow/lib/itemBrowser/itemBrowserParams";
import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import { KeyboardAwareScroll, SheetHeader, SheetModal, SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { QUESTS_MESSAGES, QUESTS_TEST_IDS } from "../../../constants/wowQuests";
import { questFilterBarChips } from "../../../utils/questFilterBarChips";
import RangeFields from "../shared/RangeFields";

interface QuestFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filter: QuestFilter;
  /** How many quests the game's own client has seen: the "Seen in game" switch is there only when it's more than none. */
  seenCount: number;
  onChange: (patch: Partial<QuestFilter>) => void;
}

/**
 * Faction, the quest's level range, "New in Forever" and "Seen in game". They apply as they are set; the two level boxes apply when
 * the field is left, so a 3 typed on the way to 30 never filters.
 */
export default function QuestFiltersSheet({ isOpen, onClose, filter, seenCount, onChange }: QuestFiltersSheetProps) {
  const { spacing } = useTheme();
  // Text a range field refused never became a filter, so Clear tells the fields to drop it.
  const [timesCleared, setTimesCleared] = useState(0);
  const chips = questFilterBarChips(filter);
  const clear = {
    label: FILTER_MESSAGES.clear,
    onPress: () => {
      onChange(chips.reduce<Partial<QuestFilter>>((all, chip) => ({ ...all, ...chip.clears }), {}));
      setTimesCleared((times) => times + 1);
    },
  };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[...(chips.length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]} title={FILTER_MESSAGES.filters} />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="on-drag" testID={QUESTS_TEST_IDS.filters}>
        <FilterChipRow
          label={QUESTS_MESSAGES.side}
          onToggle={(side) => onChange({ side: filter.side === side ? null : QUEST_SIDES.find((each) => each === side) ?? null })}
          options={QUEST_SIDE_OPTIONS}
          selected={filter.side ? [filter.side] : []}
        />
        <RangeFields
          clearToken={timesCleared}
          fromLabel={QUESTS_MESSAGES.lowestLevel}
          highest={MAX_LEVEL}
          legend={QUESTS_MESSAGES.levelLegend}
          lowest={1}
          max={filter.maxLevel}
          min={filter.minLevel}
          onChange={(minLevel, maxLevel) => onChange({ minLevel: clampInt(minLevel, 1, MAX_LEVEL), maxLevel: clampInt(maxLevel, 1, MAX_LEVEL) })}
          testID={QUESTS_TEST_IDS.levelFields}
          toLabel={QUESTS_MESSAGES.highestLevel}
        />
        <SwitchRow label={QUESTS_MESSAGES.newInForever} onValueChange={(isNew) => onChange({ isNew })} value={filter.isNew} />
        {seenCount > 0 || filter.seenInGame ? <SwitchRow label={QUESTS_MESSAGES.seenInGame} onValueChange={(seenInGame) => onChange({ seenInGame })} value={filter.seenInGame} /> : null}
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
