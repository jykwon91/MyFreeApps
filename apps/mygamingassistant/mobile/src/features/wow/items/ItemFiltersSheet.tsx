import {
  ITEM_CHANGE_LABELS,
  ITEM_CHANGE_MARKS,
  ITEM_CLASS_GROUP_LABELS,
  ITEM_LEVEL_MAX,
  ITEM_LEVEL_MIN,
  REQUIRED_LEVEL_MIN,
} from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { slotFilterLabel } from "@mygamingassistant/api-client/wow/lib/itemBrowser/slotFilterLabel";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import type { ItemBrowserFilters } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemBrowserFilters";
import type { ItemFacetCounts } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemFacetCounts";
import type { ItemIndex } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemIndex";
import { KeyboardAwareScroll, SheetHeader, SheetModal, useTheme } from "@platform/mobile";
import { useState } from "react";
import { toggledChoice } from "@mygamingassistant/api-client/wow/lib/toggledChoice";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { itemBrowserFilterChips } from "../../../utils/itemBrowserFilterChips";
import { itemFacetOptions } from "../../../utils/itemFacetOptions";
import LevelRangeFields from "./LevelRangeFields";

interface ItemFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  index: ItemIndex;
  filters: ItemBrowserFilters;
  counts: ItemFacetCounts;
  onChange: (patch: Partial<ItemBrowserFilters>) => void;
  onReset: () => void;
}

/**
 * Quality, item class, slot, armor or weapon type, Forever's marks and the two level ranges, each chip with how many items
 * it would show. They apply as they are set.
 */
export default function ItemFiltersSheet({ isOpen, onClose, index, filters, counts, onChange, onReset }: ItemFiltersSheetProps) {
  const { spacing } = useTheme();
  // Text a range field refused never became a filter, so Clear tells the fields to drop it.
  const [timesCleared, setTimesCleared] = useState(0);
  function clearAll() {
    onReset();
    setTimesCleared((times) => times + 1);
  }
  const clear = { label: FILTER_MESSAGES.clear, onPress: clearAll };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[...(itemBrowserFilterChips(filters).length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]}
        title={FILTER_MESSAGES.filters}
      />
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardDismissMode="on-drag">
        <FilterChipRow
          label={ITEM_BROWSER_COPY.qualityLegend}
          onToggle={(value) => onChange({ qualities: toggledChoice(index.qualities, filters.qualities, value) })}
          options={itemFacetOptions(index.qualities, (each) => QUALITY_LABELS[each], counts.quality, filters.qualities)}
          selected={filters.qualities}
        />
        <FilterChipRow
          label={ITEM_BROWSER_COPY.groupLegend}
          onToggle={(value) => onChange({ groups: toggledChoice(index.groups, filters.groups, value) })}
          options={itemFacetOptions(index.groups, (each) => ITEM_CLASS_GROUP_LABELS[each], counts.group, filters.groups)}
          selected={filters.groups}
        />
        <FilterChipRow
          label={ITEM_BROWSER_COPY.slotLegend}
          onToggle={(value) => onChange({ slots: toggledChoice(index.slots, filters.slots, value) })}
          options={itemFacetOptions(index.slots, slotFilterLabel, counts.slot, filters.slots)}
          selected={filters.slots}
        />
        <FilterChipRow
          label={ITEM_BROWSER_COPY.typeLegend}
          onToggle={(value) => onChange({ types: toggledChoice(index.itemTypes, filters.types, value) })}
          options={itemFacetOptions(index.itemTypes, (each) => each, counts.type, filters.types)}
          selected={filters.types}
        />
        <FilterChipRow
          label={ITEM_BROWSER_COPY.changeLegend}
          onToggle={(value) => onChange({ changes: toggledChoice(ITEM_CHANGE_MARKS, filters.changes, value) })}
          options={itemFacetOptions(ITEM_CHANGE_MARKS, (each) => ITEM_CHANGE_LABELS[each], counts.change, filters.changes)}
          selected={filters.changes}
        />
        <LevelRangeFields
          highest={MAX_LEVEL}
          clearToken={timesCleared}
          legend={ITEM_BROWSER_COPY.requiredLevelLegend}
          lowest={REQUIRED_LEVEL_MIN}
          max={filters.requiredMax}
          min={filters.requiredMin}
          onChange={(requiredMin, requiredMax) => onChange({ requiredMin, requiredMax })}
        />
        <LevelRangeFields
          highest={ITEM_LEVEL_MAX}
          clearToken={timesCleared}
          legend={ITEM_BROWSER_COPY.itemLevelLegend}
          lowest={ITEM_LEVEL_MIN}
          max={filters.itemLevelMax}
          min={filters.itemLevelMin}
          onChange={(itemLevelMin, itemLevelMax) => onChange({ itemLevelMin, itemLevelMax })}
        />
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
