import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { beastFilterChips, withoutBeastFilter } from "../../../utils/beastFilterChips";

interface BeastFilterBarProps {
  family: HunterFamily | null;
  sort: BeastSort;
  onChange: (patch: Partial<BeastFilters>) => void;
  onOpenSheet: () => void;
}

/** The Filters button for family and order, and the ones that are on. One line, so matches show above a keyboard. */
export default function BeastFilterBar({ family, sort, onChange, onOpenSheet }: BeastFilterBarProps) {
  const { spacing } = useTheme();
  const chips = beastFilterChips(family, sort);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <FiltersButton count={chips.length} onPress={onOpenSheet} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutBeastFilter(chip.kind))} />
    </View>
  );
}
