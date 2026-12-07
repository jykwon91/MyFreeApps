import { AUCTION_SORT_OPTIONS } from "@mygamingassistant/api-client/wow/data/auctionSortOptions";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ActiveFilters from "../../../components/filters/ActiveFilters";
import FiltersButton from "../../../components/filters/FiltersButton";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import type { AuctionFilterChip } from "../../../types/AuctionFilterChip";
import { withoutAuctionFilter } from "../../../utils/phoneAuctionFilters";
import ItemSortButton from "../items/ItemSortButton";

interface AuctionFilterBarProps {
  /** The filters that are on: the same chips the button counts. */
  chips: readonly AuctionFilterChip[];
  sort: AuctionFilters["sort"];
  onChange: (patch: Partial<AuctionFilters>) => void;
  onOpenFilters: () => void;
  onOpenSort: () => void;
}

/** The Filters and Sort buttons, and the filters that are on. Wraps, so matches show above a keyboard. */
export default function AuctionFilterBar({ chips, sort, onChange, onOpenFilters, onOpenSort }: AuctionFilterBarProps) {
  const { spacing } = useTheme();
  const sortLabel = AUCTION_SORT_OPTIONS.find((option) => option.id === sort)?.label ?? sort;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={AUCTION_TEST_IDS.filterBar}>
      <FiltersButton count={chips.length} onPress={onOpenFilters} />
      <ItemSortButton current={sortLabel} onPress={onOpenSort} />
      <ActiveFilters chips={chips} onRemove={(chip) => onChange(withoutAuctionFilter(chip))} />
    </View>
  );
}
