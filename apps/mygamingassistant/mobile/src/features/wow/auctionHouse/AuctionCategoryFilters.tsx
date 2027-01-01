import { AUCTION_CATEGORY_CHIPS, GEAR_CATEGORY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionCategories";
import { FILTER_PANEL_COPY } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import type { ItemCategoriesState } from "@mygamingassistant/api-client/wow/hooks/useItemCategories";
import type { AuctionFilters } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionFilters";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { auctionChipOptions, pickedChipId } from "../../../utils/auctionChipOptions";
import AuctionSubcategoryFilters from "./AuctionSubcategoryFilters";

const CATEGORY_OPTIONS = auctionChipOptions(AUCTION_CATEGORY_CHIPS);

interface AuctionCategoryFiltersProps {
  filters: AuctionFilters;
  onChange: (patch: Partial<AuctionFilters>) => void;
  /** The item categories; asked for only once a category is picked (or a link already has one). */
  categories: ItemCategoriesState;
}

/** One category (Consumable, Trade Goods ...) and, under it, one of its subclasses. */
export default function AuctionCategoryFilters({ filters, onChange, categories }: AuctionCategoryFiltersProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { category } = filters;
  return (
    <View style={{ gap: spacing.md }} testID={AUCTION_TEST_IDS.categoryGroup}>
      <FilterChipRow
        label={FILTER_PANEL_COPY.category}
        onToggle={(value) => {
          const picked = pickedChipId(AUCTION_CATEGORY_CHIPS, value);
          if (picked) onChange({ category: picked === category ? null : picked, subcategory: null });
        }}
        options={CATEGORY_OPTIONS}
        selected={category ? [category] : []}
      />
      {category === GEAR_CATEGORY ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FILTER_PANEL_COPY.gearCategoryHint}</Text> : null}
      {category !== null && category !== GEAR_CATEGORY ? (
        <AuctionSubcategoryFilters categories={categories} category={category} onSubcategory={(subcategory) => onChange({ subcategory })} subcategory={filters.subcategory} />
      ) : null}
    </View>
  );
}
