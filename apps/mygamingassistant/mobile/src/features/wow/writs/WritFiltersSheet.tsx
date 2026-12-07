import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import type { WritLocationOption } from "@mygamingassistant/api-client/wow/types/writs/writLocationOption";
import { SheetHeader, SheetModal, SheetScrollView, SwitchRow, useTheme } from "@platform/mobile";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { WRITS_MESSAGES, WRITS_TEST_IDS } from "../../../constants/wowWrits";

interface WritFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: WritFilters;
  /** The turn-in zones to pick from, each with how many writs it would show. Empty while no zone is known: the row is left out. */
  locations: readonly WritLocationOption[];
  /** How many of the sheet's filters are on: Clear shows only when there are any. */
  activeCount: number;
  onChange: (patch: Partial<WritFilters>) => void;
}

/** "Only deals", and, once a turn-in zone is known, where the writ is handed in. They apply as they are set. */
export default function WritFiltersSheet({ isOpen, onClose, filters, locations, activeCount, onChange }: WritFiltersSheetProps) {
  const { spacing } = useTheme();
  const clear = { label: FILTER_MESSAGES.clear, onPress: () => onChange({ dealsOnly: false, location: null }) };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader actions={[...(activeCount > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]} title={FILTER_MESSAGES.filters} />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} testID={WRITS_TEST_IDS.filters}>
        <SwitchRow label={WRITS_MESSAGES.dealsOnly} note={WRITS_MESSAGES.dealsOnlyHint} onValueChange={(dealsOnly) => onChange({ dealsOnly })} value={filters.dealsOnly} />
        {locations.length > 0 ? (
          <FilterChipRow
            label={WRITS_MESSAGES.locationLegend}
            onToggle={(value) => onChange({ location: filters.location === value ? null : value })}
            options={locations.map(({ value, label, count }) => ({ value, label: `${label} (${count})` }))}
            selected={filters.location === null ? [] : [filters.location]}
          />
        ) : null}
      </SheetScrollView>
    </SheetModal>
  );
}
