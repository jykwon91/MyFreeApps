import { ALL_SUBCATEGORIES_ID, AUCTION_CATEGORY_LABELS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionCategories";
import { allSubcategoriesLabel, AUCTION_LOAD_COPY, FILTER_PANEL_COPY, subcategoryLegend } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { GEAR_SKELETON_CHIPS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { ItemCategoriesState } from "@mygamingassistant/api-client/wow/hooks/useItemCategories";
import { knownSubcategory } from "@mygamingassistant/api-client/wow/lib/auctionHouse/itemCategoryLookup";
import type { AuctionCategory } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionCategory";
import { SectionError } from "@platform/mobile";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import FilterChipsSkeleton from "../../../components/filters/FilterChipsSkeleton";
import { AUCTION_MESSAGES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";

interface AuctionSubcategoryFiltersProps {
  category: AuctionCategory;
  /** The chosen subclass id; null = all of the category. */
  subcategory: number | null;
  onSubcategory: (subcategory: number | null) => void;
  categories: ItemCategoriesState;
}

/** The chosen category's subclasses (Potions, Elixirs ...) as the game names them, once the categories have loaded. */
export default function AuctionSubcategoryFilters({ category, subcategory, onSubcategory, categories }: AuctionSubcategoryFiltersProps) {
  if (categories.status === LOAD_STATUS.loading) {
    return <FilterChipsSkeleton count={GEAR_SKELETON_CHIPS} label={FILTER_PANEL_COPY.categoryLoading} testID={AUCTION_TEST_IDS.categorySkeleton} />;
  }
  if (categories.status === LOAD_STATUS.error) {
    return (
      <SectionError
        isRetrying={categories.retrying}
        message={AUCTION_LOAD_COPY.categoryError}
        onRetry={categories.retry}
        retryLabel={AUCTION_MESSAGES.retry}
        retryingLabel={AUCTION_MESSAGES.retrying}
      />
    );
  }
  const label = AUCTION_CATEGORY_LABELS[category];
  const chosen = knownSubcategory(categories.index, category, subcategory);
  const options = [
    { value: ALL_SUBCATEGORIES_ID, label: allSubcategoriesLabel(label) },
    ...(categories.index.subclasses.get(category) ?? []).map((s) => ({ value: String(s.id), label: s.label })),
  ];
  return (
    <FilterChipRow
      label={subcategoryLegend(label)}
      onToggle={(value) => onSubcategory(value === ALL_SUBCATEGORIES_ID ? null : Number(value))}
      options={options}
      selected={[chosen === null ? ALL_SUBCATEGORIES_ID : String(chosen)]}
    />
  );
}
