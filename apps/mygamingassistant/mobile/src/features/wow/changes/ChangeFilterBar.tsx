import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";
import { changeFilterChips, withoutChangeFilter } from "../../../utils/changeFilterChips";

interface ChangeFilterBarProps {
  filters: ChangeFilters;
  onChange: (patch: Partial<ChangeFilters>) => void;
  onOpenFilters: () => void;
}

/** The Filters button, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function ChangeFilterBar({ filters, onChange, onOpenFilters }: ChangeFilterBarProps) {
  const { spacing } = useTheme();
  const chips = changeFilterChips(filters);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={CHANGES_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutChangeFilter(chip))} />
    </View>
  );
}
