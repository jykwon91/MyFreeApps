import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import type { SpellbookFilterResult } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilterResult";
import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import type { SpellbookTab } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookTab";
import { KeyboardAwareScroll, SheetHeader, SheetModal, SwitchRow, useTheme } from "@platform/mobile";
import { useState } from "react";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import NumberField from "../../../components/NumberField";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { EVERY_TAB_VALUE, SPELLBOOK_MESSAGES } from "../../../constants/wowSpellbook";
import { spellbookFilterChips, spellTabOptions } from "../../../utils/spellbookFilterChips";

interface SpellbookFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  tabs: readonly SpellbookTab[];
  tab: SpellbookTab | null;
  filters: SpellbookFilters;
  result: SpellbookFilterResult;
  onChange: (patch: Partial<SpellbookFilters>) => void;
}

/** Which spell tab, only what differs from Classic, and the player's level. They apply as they're set. */
export default function SpellbookFiltersSheet({ isOpen, onClose, tabs, tab, filters, result, onChange }: SpellbookFiltersSheetProps) {
  const { spacing } = useTheme();
  // Text the level field refused never became a filter, so Clear tells the field to drop it.
  const [timesCleared, setTimesCleared] = useState(0);
  function clearAll() {
    onChange({ tab: null, differentOnly: false, level: null });
    setTimesCleared((times) => times + 1);
  }
  const clear = { label: FILTER_MESSAGES.clear, onPress: clearAll };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[...(spellbookFilterChips(filters, tab).length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]}
        title={FILTER_MESSAGES.filters}
      />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="on-drag">
        <FilterChipRow
          label={SPELLBOOK_COPY.tabGroupLabel}
          onToggle={(value) => onChange({ tab: value === EVERY_TAB_VALUE || value === String(tab?.id) ? null : Number(value) })}
          options={spellTabOptions(tabs, result)}
          selected={[tab ? String(tab.id) : EVERY_TAB_VALUE]}
        />
        <SwitchRow
          label={SPELLBOOK_MESSAGES.differentOnly(result.differentCount)}
          onValueChange={(differentOnly) => onChange({ differentOnly })}
          value={filters.differentOnly}
        />
        <NumberField
          clearToken={timesCleared}
          hint={SPELLBOOK_MESSAGES.levelHint(MAX_LEVEL)}
          label={SPELLBOOK_COPY.levelLabel}
          max={MAX_LEVEL}
          min={1}
          onChange={(level) => onChange({ level })}
          value={filters.level}
        />
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
