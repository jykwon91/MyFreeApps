import type { SpendingCategoriesListProps } from "../../types/SpendingCategoriesListProps";
import { EmptyState } from "@platform/mobile";
import { View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import ArchivedSpendingCategoryRow from "./ArchivedSpendingCategoryRow";
import { splitCategories } from "./spendingCategoryDisplay";
import SpendingCategoryRow from "./SpendingCategoryRow";

/** The loaded categories: live ones first, then archived, or an empty state when there are none. */
export default function SpendingCategoriesList({ items, canWrite }: SpendingCategoriesListProps) {
  const { live, archived } = splitCategories(items);
  if (items.length === 0) {
    return <EmptyState body={canWrite ? MESSAGES.noneBody : MESSAGES.noneViewOnlyBody} heading={MESSAGES.noneHeading} />;
  }
  return (
    <View testID="spending-categories-list">
      {live.map((category) => (
        <SpendingCategoryRow canWrite={canWrite} category={category} key={category.id} />
      ))}
      {archived.map((category) => (
        <ArchivedSpendingCategoryRow canWrite={canWrite} category={category} key={category.id} />
      ))}
    </View>
  );
}
