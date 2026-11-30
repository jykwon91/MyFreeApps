import { LoadingRegion } from "@platform/mobile";
import { SPENDING_CATEGORY_MESSAGES, SPENDING_CATEGORY_SKELETON_ROWS } from "../../constants/spendingCategories";
import SpendingCategorySkeletonRow from "./SpendingCategorySkeletonRow";

export default function SpendingCategoriesSkeleton() {
  return (
    <LoadingRegion label={SPENDING_CATEGORY_MESSAGES.loadingList} testID="spending-categories-skeleton">
      {SPENDING_CATEGORY_SKELETON_ROWS.map((row) => (
        <SpendingCategorySkeletonRow key={row} />
      ))}
    </LoadingRegion>
  );
}
