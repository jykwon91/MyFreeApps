import type { ItemBrowserFilters } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemBrowserFilters";
import type { SortDirection } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortDirection";
import type { ItemSortKey } from "@mygamingassistant/api-client/wow/types/itemBrowser/itemSortKey";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { ITEMS_TEST_IDS } from "../../../constants/wowItems";
import { itemBrowserFilterChips, withoutItemFilter } from "../../../utils/itemBrowserFilterChips";
import { itemSortChoiceFor } from "../../../utils/itemSortChoice";
import ItemSortButton from "./ItemSortButton";

interface ItemFilterBarProps {
  filters: ItemBrowserFilters;
  sort: ItemSortKey;
  direction: SortDirection;
  onChange: (patch: Partial<ItemBrowserFilters>) => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

/** The Filters and Sort buttons, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function ItemFilterBar({ filters, sort, direction, onChange, onOpenFilters, onOpenSort }: ItemFilterBarProps) {
  const { spacing } = useTheme();
  const chips = itemBrowserFilterChips(filters);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={ITEMS_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ItemSortButton current={itemSortChoiceFor(sort, direction).label} onPress={onOpenSort} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutItemFilter(filters, chip))} />
    </View>
  );
}
