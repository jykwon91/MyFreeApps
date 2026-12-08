import type { RareFilters } from "@mygamingassistant/api-client/wow/types/rares/rareFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { RARES_TEST_IDS } from "../../../constants/wowRares";
import { rareFilterBarChips } from "../../../utils/rareFilterBarChips";

interface RareFilterBarProps {
  filters: RareFilters;
  playerLevel: number | null;
  onChange: (patch: Partial<RareFilters>) => void;
  onOpenFilters: () => void;
}

/** The Filters button, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function RareFilterBar({ filters, playerLevel, onChange, onOpenFilters }: RareFilterBarProps) {
  const { spacing } = useTheme();
  const chips = rareFilterBarChips(filters, playerLevel);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={RARES_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(chip.clears)} />
    </View>
  );
}
