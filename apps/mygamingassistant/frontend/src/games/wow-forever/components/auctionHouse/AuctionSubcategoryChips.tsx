import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import AuctionFilterChips from "@/games/wow-forever/components/auctionHouse/AuctionFilterChips";
import FilterChipsSkeleton from "@/games/wow-forever/components/auctionHouse/FilterChipsSkeleton";
import { ALL_SUBCATEGORIES_ID, AUCTION_CATEGORY_LABELS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionCategories";
import { allSubcategoriesLabel, AUCTION_LOAD_COPY, FILTER_PANEL_COPY, subcategoryLegend } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterLabels";
import { GEAR_SKELETON_CHIPS } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionFilterOptions";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { knownSubcategory } from "@mygamingassistant/api-client/wow/lib/auctionHouse/itemCategoryLookup";
import type { ItemCategoriesState } from "@mygamingassistant/api-client/wow/hooks/useItemCategories";
import type { AuctionCategory } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionCategory";
import type { AuctionChipOption } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionChipOption";

interface AuctionSubcategoryChipsProps {
  category: AuctionCategory;
  /** The chosen subclass id; null = all of the category. */
  subcategory: number | null;
  onSubcategory: (subcategory: number | null) => void;
  categories: ItemCategoriesState;
}

/** The chosen category's subclasses (Potions, Elixirs ...) as the game names them, once the categories have loaded. */
export default function AuctionSubcategoryChips({ category, subcategory, onSubcategory, categories }: AuctionSubcategoryChipsProps) {
  if (categories.status === LOAD_STATUS.loading) {
    return <FilterChipsSkeleton label={FILTER_PANEL_COPY.categoryLoading} count={GEAR_SKELETON_CHIPS} testId="auction-category-skeleton" />;
  }
  if (categories.status === LOAD_STATUS.error) {
    return <LoadErrorRetry message={AUCTION_LOAD_COPY.categoryError} onRetry={categories.retry} retrying={categories.retrying} />;
  }
  const label = AUCTION_CATEGORY_LABELS[category];
  const chosen = knownSubcategory(categories.index, category, subcategory);
  const options: AuctionChipOption<string>[] = [
    { id: ALL_SUBCATEGORIES_ID, label: allSubcategoriesLabel(label) },
    ...(categories.index.subclasses.get(category) ?? []).map((s) => ({ id: String(s.id), label: s.label })),
  ];
  return (
    <AuctionFilterChips
      legend={subcategoryLegend(label)}
      options={options}
      value={[chosen === null ? ALL_SUBCATEGORIES_ID : String(chosen)]}
      onToggle={(id) => onSubcategory(id === ALL_SUBCATEGORIES_ID ? null : Number(id))}
      testId="auction-filter-subcategory"
    />
  );
}
