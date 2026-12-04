import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { RACE_FACTION_ORDER } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import type { RaceFilterCounts } from "@mygamingassistant/api-client/wow/types/races/raceFilterCounts";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import FiltersButton from "../../../components/filters/FiltersButton";
import { factionOptions, raceFilterChips, withoutRaceFilter } from "../../../utils/raceFilterChips";

interface RaceFilterBarProps {
  filters: RaceFilters;
  counts: RaceFilterCounts;
  onChange: (patch: Partial<RaceFilters>) => void;
  onOpenSheet: () => void;
}

/** Above the races: the factions, then the Filters button for class and racial status, and the ones that are on. */
export default function RaceFilterBar({ filters, counts, onChange, onOpenSheet }: RaceFilterBarProps) {
  const { spacing } = useTheme();
  const chips = raceFilterChips(filters);
  return (
    <View style={{ gap: spacing.md }}>
      <FilterChipRow
        label={RACES_COPY.faction}
        onToggle={(value) => onChange({ faction: filters.faction === value ? null : (RACE_FACTION_ORDER.find((id) => id === value) ?? null) })}
        options={factionOptions(counts)}
        selected={filters.faction ? [filters.faction] : []}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <FiltersButton count={chips.length} onPress={onOpenSheet} />
        <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutRaceFilter(chip.kind))} />
      </View>
    </View>
  );
}
