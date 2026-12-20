import type { DropRecipeFilters } from "@mygamingassistant/api-client/wow/types/dropRecipes/dropRecipeFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { DROP_RECIPES_TEST_IDS } from "../../../constants/wowDropRecipes";
import { dropRecipeFilterBarChips } from "../../../utils/dropRecipeFilterBarChips";

interface DropRecipeFilterBarProps {
  filters: DropRecipeFilters;
  onChange: (patch: Partial<DropRecipeFilters>) => void;
  onOpenFilters: () => void;
}

/** The Filters button, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function DropRecipeFilterBar({ filters, onChange, onOpenFilters }: DropRecipeFilterBarProps) {
  const { spacing } = useTheme();
  const chips = dropRecipeFilterBarChips(filters);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={DROP_RECIPES_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(chip.clears)} />
    </View>
  );
}
