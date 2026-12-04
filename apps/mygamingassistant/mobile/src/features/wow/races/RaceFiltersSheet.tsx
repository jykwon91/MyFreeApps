import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import type { RaceFilterCounts } from "@mygamingassistant/api-client/wow/types/races/raceFilterCounts";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { FILTER_MESSAGES } from "../../../constants/filters";
import { raceFilterChips, selectedStatusValues, statusOptions, toggleStatusValue } from "../../../utils/raceFilterChips";
import ClassChipRow from "../shared/ClassChipRow";

interface RaceFiltersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  filters: RaceFilters;
  counts: RaceFilterCounts;
  onChange: (patch: Partial<RaceFilters>) => void;
}

/** Which class a race must be able to be, and which racials to show. They apply as they're picked. */
export default function RaceFiltersSheet({ isOpen, onClose, filters, counts, onChange }: RaceFiltersSheetProps) {
  const { spacing } = useTheme();
  const clear = { label: FILTER_MESSAGES.clear, onPress: () => onChange({ classId: null, status: null, changedOnly: false }) };
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose}>
      <SheetHeader
        actions={[...(raceFilterChips(filters).length > 0 ? [clear] : []), { label: FILTER_MESSAGES.done, onPress: onClose }]}
        title={FILTER_MESSAGES.filters}
      />
      <SheetScrollView contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}>
        <ClassChipRow label={RACES_COPY.canBeA} onSelect={(classId) => onChange({ classId })} selected={filters.classId} />
        <FilterChipRow
          label={RACES_COPY.racialStatus}
          onToggle={(value) => onChange(toggleStatusValue(filters, value))}
          options={statusOptions(counts)}
          selected={selectedStatusValues(filters)}
        />
      </SheetScrollView>
    </SheetModal>
  );
}
