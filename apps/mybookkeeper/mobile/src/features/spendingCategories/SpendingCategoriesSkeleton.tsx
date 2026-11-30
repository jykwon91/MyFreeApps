import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES, SPENDING_CATEGORY_SKELETON_LABEL_HEIGHT, SPENDING_CATEGORY_SKELETON_ROWS } from "../../constants/spendingCategories";
import type { SpendingCategorySkeletonProps } from "../../types/SpendingCategorySkeletonProps";
import SpendingCategorySkeletonRow from "./SpendingCategorySkeletonRow";

/** Mirrors the loaded screen: the add form (for someone who can write), then the rows. */
export default function SpendingCategoriesSkeleton({ canWrite }: SpendingCategorySkeletonProps) {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={SPENDING_CATEGORY_MESSAGES.loadingList} testID="spending-categories-skeleton">
      {canWrite ? (
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }} testID="spending-categories-skeleton-add">
          <Skeleton height={SPENDING_CATEGORY_SKELETON_LABEL_HEIGHT} width="35%" />
          <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
          <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
        </View>
      ) : null}
      {SPENDING_CATEGORY_SKELETON_ROWS.map((row) => (
        <SpendingCategorySkeletonRow canWrite={canWrite} key={row} />
      ))}
    </LoadingRegion>
  );
}
