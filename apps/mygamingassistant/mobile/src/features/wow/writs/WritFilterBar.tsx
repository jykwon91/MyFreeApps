import { WRIT_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/writs/writSortOptions";
import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import type { WritSort } from "@mygamingassistant/api-client/wow/types/writs/writSort";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { WRITS_TEST_IDS } from "../../../constants/wowWrits";
import type { WritFilterChip } from "../../../types/WritFilterChip";
import { sortChoiceLabel } from "../../../utils/professionSortChoice";
import { withoutWritFilter } from "../../../utils/phoneWritFilters";
import ItemSortButton from "../items/ItemSortButton";

interface WritFilterBarProps {
  /** The filters that are on: the same chips the button counts. */
  chips: readonly WritFilterChip[];
  sort: WritSort;
  onChange: (patch: Partial<WritFilters>) => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

/** The Filters and Sort buttons, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function WritFilterBar({ chips, sort, onChange, onOpenFilters, onOpenSort }: WritFilterBarProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={WRITS_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ItemSortButton current={sortChoiceLabel(WRIT_SORT_CHOICES, sort)} onPress={onOpenSort} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutWritFilter(chip))} />
    </View>
  );
}
